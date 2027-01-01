/**
 * Facade writers for map/fog/walls/drawings. These
 * all touch map-visible state; they live together so the "commit
 * locally, send one event" pattern is in one readable file.
 */

import { allocateEntityId } from '../../utils/stable-id.js';
import { getActiveMap, canDraw, canRemoveMark } from '../reader.js';
import { segmentBlockedByWalls } from '../../utils/geometry.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { validateWall, validateLight, validatePin, areValidStrokePoints } from '../../utils/schemas/content.js';
import { updateSettings } from './session-writers.js';
import { requireGM } from './require-gm.js';
import { writeFog, addFogCells, deleteFog } from '../fog-store.js';
import { syncHPFromToken } from '../hp-sync.js';
import { syncHarmFromToken } from '../harm-sync.js';
import { logger } from '../../utils/logger.js';
import { aroundDoor, doorSlack } from '../../map/doors.js';
import { setPreviewMap } from '../map-preview.js';
import { FOG_MODES, FOG_START } from '../../utils/ui-constants.js';

/**
 * Run a Valibot-backed validator on a write payload. The schemas
 * require `map_id` which most writer call sites don't pass - those
 * sites mean "for the active map," so we auto-fill it before
 * validation. Throws VTTError(VALIDATION) on failure so the call
 * site's existing .catch(showErrorNotification) chain surfaces it.
 */
function _validateWritePayload(sm, payload, validate, kind) {
  const withMap = payload?.map_id ? payload : { ...payload, map_id: sm.activeMapId };
  try {
    validate(withMap);
  } catch (e) {
    // VTTError from the schema layer carries the field-specific message.
    throw e instanceof VTTError
      ? e
      : new VTTError(ErrorType.VALIDATION, `Invalid ${kind}: ${e.message}`, e);
  }
  return withMap;
}

export async function updateFog(sm, fog) {
  requireGM(sm, 'change fog of war');
  // Drop any caller-supplied base_version (CRDT obviates the LWW guard).
  const id = sm.activeMapId;
  if (!id) return;
  writeFog(sm.yjs, id, fog);
}

export async function revealFogAroundToken(sm, tokenId, radiusFeet) {
  const token = sm.tokens.get(tokenId);
  const map = getActiveMap(sm);
  if (!token || !map || token.map_id !== sm.activeMapId) return;

  const units = sm.settings?.systemConfig?.movement?.unitsPerCell || 5;
  const radiusCells = Math.ceil(radiusFeet / units);
  const revealed = new Set(sm.fog.revealed || []);
  const added = [];
  const centerCol = token.col + (token.size || 1) / 2;
  const centerRow = token.row + (token.size || 1) / 2;
  const cellPx = map.cell_px || 40;
  const originPx = { x: centerCol * cellPx, y: centerRow * cellPx };
  const walls = sm.walls ? [...sm.walls.values()].filter((w) => w.map_id === sm.activeMapId) : [];

  for (let r = -radiusCells; r <= radiusCells; r++) {
    for (let c = -radiusCells; c <= radiusCells; c++) {
      const col = Math.floor(centerCol + c);
      const row = Math.floor(centerRow + r);
      if (col < 0 || row < 0 || col >= map.width_cells || row >= map.height_cells) continue;
      if (Math.sqrt(c * c + r * r) > radiusCells) continue;
      if (walls.length > 0) {
        const target = { x: (col + 0.5) * cellPx, y: (row + 0.5) * cellPx };
        if (segmentBlockedByWalls(originPx, target, walls)) continue;
      }
      const key = `${col},${row}`;
      if (!revealed.has(key)) {
        revealed.add(key);
        added.push(key);
      }
    }
  }

  if (added.length > 0) addFogCells(sm.yjs, sm.activeMapId, added);
}

/**
 * Initiative is one global order, so by default a combat carries across
 * a map switch: the strip keeps listing combatants who are no longer on
 * the map, and End Turn can advance to one nobody can see. Whether that
 * is right depends on the fiction, so `settings.combat_follows_map`
 * lets the GM choose. Default true, which is the behaviour that
 * shipped.
 * @param {string | null} id null puts the map away, so the room has none
 */
export async function switchMap(sm, id) {
  requireGM(sm, 'switch maps');
  if (id !== null && !sm.maps.has(id)) return;
  if (sm.settings?.combat_follows_map === false && sm.initiative?.active) {
    sm.yjs.initiativeMap.set('', { active: false, round: 0, current_index: 0, order: [] });
  }
  // Through updateSettings so the resolved systemConfig never lands
  // in room state.
  return updateSettings(sm, { ...sm.settings, active_map_id: id });
}

/**
 * A new map reaches players only when the GM shows it, so the GM lands in
 * a preview of it. The first map of a room goes straight to players. Fog
 * starts covering the whole map unless the GM asked for it lifted.
 * @param {{ fogStart?: string }} [options]
 */
export async function createMap(sm, config, options = {}) {
  requireGM(sm, 'create maps');
  const id = await allocateEntityId('map', sm.maps);
  sm.yjs.mapsMap.set(id, config);
  if (options.fogStart === FOG_START.REVEALED) writeFog(sm.yjs, id, { mode: FOG_MODES.VISIBLE, revealed: [] });
  if (sm.maps.size > 1) setPreviewMap(id);
  else await switchMap(sm, id);
  return id;
}

export async function updateMap(sm, id, config) {
  requireGM(sm, 'edit maps');
  sm.yjs.mapsMap.set(id, config);
}

export async function deleteMap(sm, id) {
  requireGM(sm, 'delete maps');
  if (!sm.maps.has(id)) return;
  if (sm.maps.size === 1) {
    throw new VTTError(ErrorType.VALIDATION, "You can't delete the last map. Make another map first.");
  }
  const nextId = [...sm.maps.keys()].find((key) => key !== id);
  const y = sm.yjs;
  y.doc.transact(() => {
    for (const ymap of [y.tokensMap, y.wallsMap, y.lightsMap, y.pinsMap, y.pathsMap, y.templatesMap]) {
      for (const [key, value] of [...ymap.entries()]) {
        if (value.map_id === id) ymap.delete(key);
      }
    }
    const strokes = y.drawingsArray.toArray();
    for (let i = strokes.length - 1; i >= 0; i--) {
      if (strokes[i]?.map_id === id) y.drawingsArray.delete(i, 1);
    }
    deleteFog(y, id);
    y.mapsMap.delete(id);
  }, 'map-delete');
  if (sm.previewMapId === id) sm.previewMap(null);
  if (sm.roomMapId === id) await switchMap(sm, nextId);
}

export async function duplicateMap(sm, id) {
  requireGM(sm, 'duplicate maps');
  const source = sm.maps.get(id);
  if (!source) throw new Error('Not found');
  return createMap(sm, { ...source, name: `${source.name} (Copy)` });
}

export async function addWall(sm, wall) {
  requireGM(sm, 'add a wall');
  if (!wall?.id) throw new Error('Wall must have id');
  const next = _validateWritePayload(sm, wall, validateWall, 'wall');
  sm.yjs.wallsMap.set(next.id, next);
}

/** Puts a door in place. Walls and doors in line with it give way, or it would open onto a wall. */
export async function addDoor(sm, door) {
  requireGM(sm, 'add a door');
  const next = _validateWritePayload(sm, door, validateWall, 'wall');
  const slack = doorSlack(sm.maps.get(next.map_id));
  const { wallsMap, doc } = sm.yjs;
  doc.transact(() => {
    for (const [id, wall] of [...wallsMap.entries()]) {
      if (wall.map_id !== next.map_id) continue;
      const left = aroundDoor(wall, next, slack);
      if (left[0] === wall) continue;
      wallsMap.delete(id);
      left.forEach((piece, i) => {
        const pieceId = i === 0 ? id : `${id}-${next.id}`;
        wallsMap.set(pieceId, { ...piece, id: pieceId });
      });
    }
    wallsMap.set(next.id, next);
  });
}

export async function updateWall(sm, id, patch) {
  requireGM(sm, 'edit a wall');
  const existing = sm.walls.get(id);
  if (!existing) return;
  const merged = { ...existing, ...patch, id };
  const next = _validateWritePayload(sm, merged, validateWall, 'wall');
  sm.yjs.wallsMap.set(id, next);
}

export async function removeWall(sm, id) {
  requireGM(sm, 'remove a wall');
  if (!sm.walls.has(id)) return;
  sm.yjs.wallsMap.delete(id);
}

export async function addLight(sm, light) {
  requireGM(sm, 'add a light');
  if (!light?.id) throw new Error('Light must have id');
  const next = _validateWritePayload(sm, light, validateLight, 'light');
  sm.yjs.lightsMap.set(next.id, next);
}

export async function removeLight(sm, id) {
  requireGM(sm, 'remove a light');
  if (!sm.lights.has(id)) return;
  sm.yjs.lightsMap.delete(id);
}

export async function addPin(sm, pin) {
  requireGM(sm, 'add a pin');
  if (!pin?.id) throw new Error('Pin must have id');
  const next = _validateWritePayload(sm, pin, validatePin, 'pin');
  sm.yjs.pinsMap.set(next.id, next);
}

export async function updatePin(sm, id, patch) {
  requireGM(sm, 'edit a pin');
  const existing = sm.pins.get(id);
  if (!existing) return;
  const merged = { ...existing, ...patch, id };
  const next = _validateWritePayload(sm, merged, validatePin, 'pin');
  sm.yjs.pinsMap.set(id, next);
}

export async function removePin(sm, id) {
  requireGM(sm, 'remove a pin');
  if (!sm.pins.has(id)) return;
  const y = sm.yjs;
  y.doc.transact(() => {
    for (const [pathId, path] of [...y.pathsMap.entries()]) {
      if (path.from_pin_id === id || path.to_pin_id === id) y.pathsMap.delete(pathId);
    }
    y.pinsMap.delete(id);
  });
}

export async function addDrawing(sm, stroke) {
  if (!canDraw(sm)) throw new VTTError(ErrorType.PERMISSION, 'The GM has turned off player drawing.');
  if (stroke?.points !== undefined) {
    if (!areValidStrokePoints(stroke.points)) {
      throw new VTTError(ErrorType.VALIDATION, 'Invalid or oversized drawing stroke points');
    }
  }
  sm.yjs.drawingsArray.push([{ ...stroke, author_id: sm.widgetManager?.userId }]);
}

export async function removeDrawing(sm, id) {
  const arr = sm.yjs.drawingsArray;
  const idx = arr.toArray().findIndex((s) => s.id === id);
  if (idx < 0) return;
  if (!canRemoveMark(sm, arr.get(idx))) {
    throw new VTTError(ErrorType.PERMISSION, 'You can only erase your own drawings.');
  }
  arr.delete(idx, 1);
}

export async function clearDrawings(sm) {
  requireGM(sm, 'clear drawings');
  const arr = sm.yjs.drawingsArray;
  if (arr.length > 0) arr.delete(0, arr.length);
}

/** Damage writes a token and its sheet. Only the token has an undo history, so its harm goes to the sheet again. */
function withSheetHarm(sm, step) {
  const { tokensMap } = sm.yjs;
  const before = new Map(tokensMap.entries());
  const done = step();
  for (const [id, was] of before) {
    const now = tokensMap.get(id);
    if (!now?.sheet_id) continue;
    if (now.hp_current !== was.hp_current) syncHPFromToken(sm, id, now);
    syncHarmFromToken(sm, was, now).catch((err) => logger.warn('writer', `Sheet harm after undo failed: ${err?.message || err}`));
  }
  return done;
}

export function undoDrawing(sm) {
  return withSheetHarm(sm, () => sm.yjs.undo());
}

export function redoDrawing(sm) {
  return withSheetHarm(sm, () => sm.yjs.redo());
}
