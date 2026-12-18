/**
 * Tokens + per-collection CRUD facade writers
 * (characters, NPCs, items, spells, handouts, tables). Tokens get
 * position validation and wall-collision checks; the other entities
 * share a common upsert/remove factory.
 */

import { EVENT_TYPES } from '../../utils/constants.js';
import { canMoveToken, isGmLevel } from '../reader.js';
import { syncInitiativeOrderHP } from '../hp-sync.js';
import { poolFields } from '../rulesets.js';
import { segmentsIntersect } from '../../utils/geometry.js';
import { playerMayWriteToken } from '../token-write-guard.js';
import { revealFogAroundToken } from './world-writers.js';
import { getCombatSettings } from '../../utils/combat-settings.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { logger } from '../../utils/logger.js';

export async function updateToken(sm, tokenId, token) {
  const userId = sm.userId ?? sm.widgetManager?.userId;
  const enforceAuth = Boolean(userId && sm.powerLevels);

  if (Object.keys(token).length === 0) {
    if (enforceAuth && !isGmLevel(sm.powerLevels, userId)) {
      throw new VTTError(ErrorType.PERMISSION, 'Denied');
    }
    sm.yjs.tokensMap.delete(tokenId);
    return;
  }

  if (enforceAuth && !isGmLevel(sm.powerLevels, userId) && !playerMayWriteToken(sm, userId, tokenId, token)) {
    throw new VTTError(ErrorType.PERMISSION, 'Denied');
  }

  const map = sm.map;
  if (map && typeof token.col === 'number' && typeof token.row === 'number') {
    const size = token.size || 1;
    const maxCol = Math.max(0, (map.width_cells || 0) - size);
    const maxRow = Math.max(0, (map.height_cells || 0) - size);
    token = {
      ...token,
      col: Math.max(0, Math.min(token.col, maxCol)),
      row: Math.max(0, Math.min(token.row, maxRow)),
    };
  }
  sm.yjs.tokensMap.set(tokenId, token);
}

export async function updateTokenPosition(sm, tokenId, col, row) {
  const token = sm.tokens.get(tokenId);
  if (!token || !canMoveToken(sm, tokenId)) throw new Error('Denied');
  
  const map = sm.map;
  const size = token.size || 1;
  const maxCol = map ? Math.max(0, map.width_cells - size) : col;
  const maxRow = map ? Math.max(0, map.height_cells - size) : row;
  const newCol = Math.max(0, Math.min(col, maxCol));
  const newRow = Math.max(0, Math.min(row, maxRow));

  if (map && _crossesSolidWall(sm, token, newCol, newRow, map.cell_px || 40)) {
    throw new VTTError(ErrorType.WALL_BLOCKED, 'Blocked by wall');
  }
  // New object, never an in-place mutation of the mirror entry: the
  // mirror belongs to the Yjs bridge, and mutating it directly leaves
  // local state changed even when the write throws.
  const next = { ...token, col: newCol, row: newRow };
  sm.yjs.tokensMap.set(tokenId, next);

  const bright = typeof next.vision_radius === 'number' ? next.vision_radius : 0;
  const dark = typeof next.darkvision_radius === 'number' ? next.darkvision_radius : 0;
  const sightRadius = Math.max(bright, dark);
  if (sightRadius > 0 && getCombatSettings().auto_reveal_fog) {
    revealFogAroundToken(sm, tokenId, sightRadius).catch((err) => {
      logger.warn('writer', `revealFogAroundToken failed: ${err?.message || err}`);
    });
  }
}

function _crossesSolidWall(sm, token, newCol, newRow, cellPx) {
  if (!sm.walls || sm.walls.size === 0) return false;
  if (token.col === newCol && token.row === newRow) return false;
  const size = token.size || 1;
  const from = { x: (token.col + size / 2) * cellPx, y: (token.row + size / 2) * cellPx };
  const to = { x: (newCol + size / 2) * cellPx, y: (newRow + size / 2) * cellPx };
  for (const wall of sm.walls.values()) {
    if (wall?.map_id !== token.map_id) continue;
    if (wall?.blocks_movement === false) continue;
    if (!wall?.p1 || !wall?.p2) continue;
    if (segmentsIntersect(from, to, wall.p1, wall.p2)) return true;
  }
  return false;
}

// Every VTT entity type writes through its Y.Map. The Y.Map's observer
// mirrors into sm[coll] via _wireYjsBridges, so consumers reading
// sm.tokens / sm.characters / etc. see the change after the next tick.
function _assertEntityWritePermission(sm, coll, id, action, value) {
  const userId = sm.userId ?? sm.widgetManager?.userId;
  if (isGmLevel(sm.powerLevels, userId)) return;

  if (coll === 'npcs') {
    throw new VTTError(ErrorType.PERMISSION, 'Denied: only GM can modify or delete NPCs');
  }

  if (coll === 'characters') {
    const existing = sm.characters?.get(id) ?? sm.yjs?.charactersMap?.get(id);
    if (existing) {
      const owner = existing.player_user_id || existing.claimed_by_user_id;
      const claiming = !owner && action === 'update' && value?.claimed_by_user_id === userId;
      if (owner !== userId && !claiming) {
        throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot modify or delete unowned or another player character');
      }
    } else if (action === 'delete') {
      throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot delete unowned character');
    } else if (value && value.player_user_id && value.player_user_id !== userId) {
      throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot create character for another player');
    }
  }

  const enforceAuth = Boolean(userId && sm.powerLevels);
  if (!enforceAuth) return;

  if (coll === 'handouts' || coll === 'tables') {
    throw new VTTError(ErrorType.PERMISSION, 'Denied: only GM can modify or delete handouts and tables');
  }

  if (coll === 'pages') {
    const existing = sm.pages?.get?.(id) ?? sm.yjs?.pagesMap?.get?.(id);
    if (existing) {
      const isAuthor = existing.author === userId;
      const isGmNonPrivate = isGmLevel(sm.powerLevels, userId) && existing.visibility !== 'private';
      const isGmUnattributed = !existing.author && isGmLevel(sm.powerLevels, userId);
      if (!isAuthor && !isGmNonPrivate && !isGmUnattributed) {
        throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot modify or delete page');
      }
      if (action === 'update' && value?.author && existing.author && value.author !== existing.author && !isGmLevel(sm.powerLevels, userId)) {
        throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot reassign page author');
      }
    } else if (action === 'delete' && !isGmLevel(sm.powerLevels, userId)) {
      throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot delete unknown page');
    } else if (action === 'update' && value?.author && value.author !== userId && !isGmLevel(sm.powerLevels, userId)) {
      throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot create page for another author');
    }
  }
}

function _collectionUpsert(coll, _type, yjsField) {
  return async function (sm, id, value) {
    if (coll === 'handouts' || coll === 'tables' || coll === 'pages') {
      _assertEntityWritePermission(sm, coll, id, 'update', value);
    }
    sm.yjs[yjsField].set(id, value);
  };
}

function _collectionRemove(coll, _type, yjsField) {
  return async function (sm, id) {
    if (coll === 'npcs' || coll === 'characters' || coll === 'handouts' || coll === 'tables' || coll === 'pages') {
      _assertEntityWritePermission(sm, coll, id, 'delete');
    }
    sm.yjs[yjsField].delete(id);
  };
}

// Sheets (characters + NPCs) propagate their image_url to every token
// bound by sheet_id. The Konva renderer reads token.image_url directly
// (see src/map/layers/tokens.js), so without this, picking a new icon
// on the sheet form leaves on-canvas tokens stuck on the old portrait.
// One Y.Doc transaction = one bridge fire = one render frame for both
// the sheet AND all bound tokens.
function _sheetUpsert(yjsField, coll) {
  return async function (sm, id, value) {
    if (coll === 'npcs' || coll === 'characters') {
      _assertEntityWritePermission(sm, coll, id, 'update', value);
    }
    const nextUrl = value?.image_url ?? null;
    const hpCurrent = value?.hp_current;
    const hpMax = value?.hp_max;
    const syncHp = hpCurrent !== undefined || hpMax !== undefined;
    const pool = poolFields(sm.settings?.systemConfig, value);
    sm.yjs.doc.transact(() => {
      sm.yjs[yjsField].set(id, value);
      for (const [tokenId, token] of sm.tokens.entries()) {
        if (token?.sheet_id !== id) continue;
        const urlChanged = (token.image_url ?? null) !== nextUrl;
        const hpChanged = syncHp && (
          (hpCurrent !== undefined && token.hp_current !== hpCurrent) ||
          (hpMax !== undefined && token.hp_max !== hpMax)
        );
        const poolChanged = Object.entries(pool).some(([field, number]) => token[field] !== number);
        if (!urlChanged && !hpChanged && !poolChanged) continue;
        sm.yjs.tokensMap.set(tokenId, {
          ...token,
          ...pool,
          image_url: nextUrl,
          ...(hpCurrent !== undefined ? { hp_current: hpCurrent } : {}),
          ...(hpMax !== undefined ? { hp_max: hpMax } : {}),
        });
      }
      if (syncHp && sm.initiative?.active && sm.yjs?.initiativeMap) {
        const { order, changed } = syncInitiativeOrderHP(sm.initiative.order, {
          sheetId: id, tokens: sm.tokens, hpCurrent, hpMax,
        });
        if (changed) sm.yjs.initiativeMap.set('', { ...sm.initiative, order });
      }
    });
  };
}

export const updateCharacter = _sheetUpsert('charactersMap', 'characters');
export const deleteCharacter = _collectionRemove('characters', EVENT_TYPES.CHARACTER, 'charactersMap');
export const updateNPC       = _sheetUpsert('npcsMap', 'npcs');
export const deleteNPC       = _collectionRemove('npcs',       EVENT_TYPES.NPC,       'npcsMap');
export const updateItem      = _collectionUpsert('items',      EVENT_TYPES.ITEM,      'itemsMap');
export const deleteItem      = _collectionRemove('items',      EVENT_TYPES.ITEM,      'itemsMap');
export const updateSpell     = _collectionUpsert('spells',     EVENT_TYPES.SPELL,     'spellsMap');
export const deleteSpell     = _collectionRemove('spells',     EVENT_TYPES.SPELL,     'spellsMap');
export const updateHandout   = _collectionUpsert('handouts',   EVENT_TYPES.HANDOUT,   'handoutsMap');
export const deleteHandout   = _collectionRemove('handouts',   EVENT_TYPES.HANDOUT,   'handoutsMap');
export const updateTable     = _collectionUpsert('tables',     EVENT_TYPES.TABLE,     'tablesMap');
export const deleteTable     = _collectionRemove('tables',     EVENT_TYPES.TABLE,     'tablesMap');
export const updatePage      = _collectionUpsert('pages',      EVENT_TYPES.PAGE,      'pagesMap');
export const deletePage      = _collectionRemove('pages',      EVENT_TYPES.PAGE,      'pagesMap');

export async function setPageThreadRoot(sm, id, eventId) {
  const current = sm.yjs.pagesMap.get(id);
  if (!current) throw new Error(`setPageThreadRoot: unknown page ${id}`);
  const userId = sm.userId ?? sm.widgetManager?.userId;
  if (Boolean(userId && sm.powerLevels) && current.visibility === 'private' && current.author && current.author !== userId) {
    throw new VTTError(ErrorType.PERMISSION, 'Denied: cannot modify private page thread root');
  }
  const existing = current.thread_root_event_id ?? null;
  if (existing && existing !== eventId) {
    throw new Error(`setPageThreadRoot: page ${id} already has thread root ${existing}`);
  }
  if (existing === eventId) return;
  sm.yjs.pagesMap.set(id, { ...current, thread_root_event_id: eventId });
}
