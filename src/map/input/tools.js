/**
 * Konva-stage tool input pipeline.
 *
 * Stage-event wiring + tool-mode dispatch. Pure stroke math (state,
 * builders) lives in `./strokes.js`; the parts callers reach for
 * through this module are re-exported at the historical path.
 */
import { onOpenMap, wallAt, templateAt, pinAt, lightAt, strokeHitTest } from '../hit-test.js';
import { pathAt } from '../path-geometry.js';
import { connectPinAt } from '../actions/connect-pins.js';
import { copiesOnShow } from '../copies-on-show.js';
import { copyAt } from '../connected-maps.js';
import { askToTravel } from '../actions/ask-gm.js';
import { pendingPlacementSignal } from '../../state/signals.js';
import { spawnItemToken } from '../../ui/tables/loot-actions.js';
import { clampToMap } from './clamp-coords.js';
import { cellForToken } from '../token-geometry.js';
import { reportDenied } from './token-drag.js';
import { awaitsSecondTap, isTap, takeFirstTap } from './two-taps.js';
import { showErrorNotification } from '../../utils/errorHandling.js';
import { addMeasurePoint, beginMeasure, continueMeasure, endMeasure, moveMeasure } from './measure.js';
import { clearPingMode } from '../one-shot-mode.js';
import {
  strokeBegin, strokeUpdate, strokeFinish, strokeCancel,
  strokeIsActive, strokeStart, buildStroke, buildWall, buildTemplate, buildLight,
} from './strokes.js';
import { setupTouchTools } from './touch-tools.js';
import { VTT_EVENTS } from '../../utils/constants.js';
import { gridTypeOf } from '../../utils/grid-coords.js';
import { handFree, openConnectedMapAt, pressMapAt, tokenUnder } from './press-map.js';
import { asDoor, doorAt } from '../doors.js';
import { setDoorOpen } from '../actions/door-actions.js';
import { drawsDoorsSignal } from '../../state/ui-signals.js';
import { drawsGmView } from '../view-as-player.js';
import {
  isFogBrushTool, beginFogBrush, extendFogBrush, commitFogBrush, cancelBrushStroke,
} from '../actions/fog-brush.js';

export { strokeCancel, strokeIsActive, buildStroke, buildWall, buildTemplate };

function worldCoords(mr, e) {
  // Real Konva input keeps `stage.getPointerPosition()` in sync; in
  // tests that fire events synthetically, fall back to evt.client*
  // (or touch client*) minus the container's bounding rect.
  const p = mr.stage?.getPointerPosition?.();
  if (p && (p.x !== 0 || p.y !== 0)) {
    return { x: (p.x - (mr.view?.x ?? 0) - mr.panX) / mr.zoom, y: (p.y - (mr.view?.y ?? 0) - mr.panY) / mr.zoom };
  }
  const pt = e?.evt?.touches?.[0] ?? e?.evt?.changedTouches?.[0] ?? e?.evt;
  if (pt && typeof pt.clientX === 'number') {
    const rect = mr.stage.container().getBoundingClientRect();
    const sx = pt.clientX - rect.left;
    const sy = pt.clientY - rect.top;
    return { x: (sx - mr.panX) / mr.zoom, y: (sy - mr.panY) / mr.zoom };
  }
  return { x: 0, y: 0 };
}

function onMouseDown(mr, e) {
  const ev = e.evt;
  mr._suppressNextClick = false;
  if (ev.button === 1 || (ev.button === 0 && mr._spaceDown)) return;
  if (mr.areaSelectionMode) {
    const { x, y } = worldCoords(mr, e);
    if (!awaitsSecondTap()) mr.areaSelectionStart = { x, y };
    mr.areaSelectionCurrent = { x, y };
    mr.render();
    return;
  }
  const { x, y } = worldCoords(mr, e);
  if (mr.activeTool === 'pointer') {
    if (ev.button !== 0) return;
    // A press on a token is the start of that token's Konva drag.
    const hit = tokenUnder(mr, x, y);
    if (hit) return;
    mr.beginSelectMarquee?.(x, y);
    return;
  }
  if (!awaitsSecondTap() && !(ev.shiftKey && continueMeasure(mr))) _startToolAction(mr, x, y);
}

function onMouseMove(mr, e) {
  if (mr.areaSelectionMode && mr.areaSelectionStart) {
    const { x, y } = worldCoords(mr, e);
    mr.areaSelectionCurrent = { x, y };
    mr.requestRender();
    return;
  }
  if (!strokeIsActive()) return;
  // The button came up where this page could not see it.
  if (mr._fogBrush && e.evt.buttons === 0) { cancelBrushStroke(mr); return; }
  const { x, y } = worldCoords(mr, e);
  if (mr.activeTool === 'measure') moveMeasure(mr, { x, y });
  strokeUpdate({ x, y }, { track: mr.activeTool === 'pencil' });
  if (isFogBrushTool(mr.activeTool)) extendFogBrush(mr, x, y);
  mr.requestRender();
}

async function onMouseUp(mr, e) {
  if (mr.areaSelectionMode && mr.areaSelectionStart) {
    if (e.evt.button !== 0) return;
    const second = awaitsSecondTap();
    if (takeFirstTap(mr, !isTap(mr, mr.areaSelectionStart, worldCoords(mr, e)))) return;
    if (second) mr._suppressNextClick = true;
    await mr.completeAreaSelection?.();
    const c = mr.stage.container();
    // Calibration stays armed for another drag, so it keeps its crosshair.
    if (c?.style && !mr.areaSelectionMode) c.style.cursor = 'default';
    return;
  }
  if (!strokeIsActive()) return;
  if (e.evt.button !== 0) return;
  const { x, y } = worldCoords(mr, e);
  strokeUpdate({ x, y }, { track: mr.activeTool === 'pencil' });
  const second = awaitsSecondTap();
  const moved = !isTap(mr, strokeStart(), { x, y });
  if (mr.activeTool === 'measure' && e.evt.shiftKey && (second || moved) && addMeasurePoint(mr, { x, y })) return;
  if (takeFirstTap(mr, moved)) return;
  await _finalizeToolAction(mr, second);
}

/**
 * One-shot placement clicks ("Drop on map" from a loot roll, "Add
 * token" from the Scene toolbar). Returns true when the click was
 * consumed so onClick skips the pointer / facing / ping flow.
 */
export async function consumePendingPlacement(mr, x, y) {
  const pending = pendingPlacementSignal.value;
  if (!pending) return false;
  const map = mr.state.map;
  const px = map?.cell_px || 40;
  const { col, row } = clampToMap(map, x / px, y / px);

  if (pending.kind === 'item-token' && mr._ui) {
    pendingPlacementSignal.value = null;
    try { await spawnItemToken(mr._ui, pending.itemId, { col, row }); }
    catch (err) {
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.ERROR, { detail: { message: 'Failed to drop item', error: err } }));
    }
    mr.render();
    return true;
  }
  if (pending.kind === 'move-token') {
    pendingPlacementSignal.value = null;
    const token = mr.state.tokens.get(pending.tokenId);
    const copy = copyAt(copiesOnShow(mr), x / px, y / px);
    if (token && copy) askToTravel(mr, copy.pin.id);
    else if (token) {
      const cell = cellForToken(token, map, gridTypeOf(mr.state), x, y);
      await mr.state.updateTokenPosition(pending.tokenId, cell.col, cell.row).catch((err) => reportDenied(mr, err));
    }
    mr.render();
    return true;
  }
  if (pending.kind === 'new-token') {
    pendingPlacementSignal.value = null;
    mr.showAddTokenDialog?.(col, row);
    mr.render();
    return true;
  }
  return false;
}

async function handleTapAction(mr, x, y, { shiftKey = false } = {}) {
  // Synchronous guard: awaiting unconditionally would defer the ping /
  // selection flow to a microtask, and callers observe those synchronously.
  if (pendingPlacementSignal.value) {
    if (await consumePendingPlacement(mr, x, y)) return;
  }

  if (mr._facingModeTokenId) {
    const t = mr.state.tokens.get(mr._facingModeTokenId);
    if (t) {
      const px = mr.state.map?.cell_px || 40;
      const tx = t.x !== undefined ? t.x : (t.col + (t.size || 1) / 2) * px;
      const ty = t.y !== undefined ? t.y : (t.row + (t.size || 1) / 2) * px;
      const angle = Math.atan2(y - ty, x - tx);
      try { await mr.state.updateToken(t.id, { ...t, facing: _safeCoord(angle) }); }
      catch (err) {
        window.dispatchEvent(new CustomEvent(VTT_EVENTS.ERROR, { detail: { message: 'Failed to set facing', error: err } }));
      }
    }
    mr._exitFacingMode?.();
    mr.render();
    return;
  }
  if (mr._pingMode) {
    mr.broadcastPing(x, y); clearPingMode(mr);
    mr.render(); return;
  }
  if (mr.activeTool !== 'pointer') return;
  const t = tokenUnder(mr, x, y);
  // Shift extends the selection so a GM can gather a group without
  // starting over; a plain click still replaces it.
  if (shiftKey && t) mr.toggleSelectedToken?.(t.id);
  else mr.setSelectedToken(t ? t.id : null);
}

async function onClick(mr, e) {
  if (mr.isDragging) return;
  // The click that follows a committed marquee drag would otherwise
  // land on empty ground and clear what the drag just selected.
  if (mr._suppressNextClick) { mr._suppressNextClick = false; return; }
  const { x, y } = worldCoords(mr, e);
  if (e.evt?.button === 0 && pressMapAt(mr, x, y, e.evt.clientX, e.evt.clientY)) return;
  await handleTapAction(mr, x, y, { shiftKey: !!(e?.evt?.shiftKey) });
}

// Angle sanitiser for Matrix JSON - NaN / Infinity round to 0,
// finite numbers keep two decimals of precision.
function _safeCoord(val) {
  if (typeof val !== 'number' || !isFinite(val) || isNaN(val)) return 0;
  return Number(val.toFixed(2));
}

function dispatchContextMenu(mr, screenX, screenY, worldX, worldY) {
  const cellPx = mr.state.map?.cell_px ?? 40;
  const isGM = drawsGmView(mr);
  // Tokens take priority - a pin under a token would otherwise be
  // unreachable through the right-click menu.
  const token = tokenUnder(mr, worldX, worldY);
  if (token) { mr.showTokenContextMenu?.(token, screenX, screenY); return; }
  const pin = pinAt({ pins: onOpenMap(mr, mr.state.pins), x: worldX, y: worldY, cellPx, isGM });
  if (pin) { mr.showPinContextMenu?.(pin, screenX, screenY); return; }
  const door = isGM && doorAt(mr, worldX, worldY);
  if (door) { mr.showDoorContextMenu?.(door, screenX, screenY); return; }
  if (handFree(mr) && openConnectedMapAt(mr, worldX, worldY, screenX, screenY)) return;
  if (isGM) {
    // Clamp to map bounds: a right-click past the panned origin can
    // yield negative world coords and the token schema requires col
    // / row >= 0. Without this the resulting "Add Token Here" form
    // would silently fail validation on submit.
    const { col, row } = clampToMap(mr.state.map, worldX / cellPx, worldY / cellPx);
    mr.showMapContextMenu?.(screenX, screenY, col, row);
  }
}

function onContextMenu(mr, e) {
  e.evt?.preventDefault?.();
  const { x, y } = worldCoords(mr, e);
  dispatchContextMenu(mr, e.evt?.clientX ?? 0, e.evt?.clientY ?? 0, x, y);
}

export function setupTools(mr) {
  const stage = mr.stage;
  if (!stage) return () => {};

  stage.on('mousedown.tools',   (e) => onMouseDown(mr, e));
  stage.on('mousemove.tools',   (e) => onMouseMove(mr, e));
  stage.on('mouseup.tools',     (e) => onMouseUp(mr, e));
  stage.on('click.tools',       (e) => onClick(mr, e));
  stage.on('contextmenu.tools', (e) => onContextMenu(mr, e));

  // A brush stroke is left behind when the button comes up off the stage
  // or the window loses focus; the stage never hears of either.
  const onWindowMouseUp = (e) => {
    if (mr._fogBrush && !stage.container().contains(e.target)) cancelBrushStroke(mr);
  };
  const onWindowBlur = () => { if (mr._fogBrush) cancelBrushStroke(mr); };
  window.addEventListener('mouseup', onWindowMouseUp);
  window.addEventListener('blur', onWindowBlur);

  const disposeTouch = setupTouchTools(mr, {
    worldCoords,
    dispatchContextMenu,
    startToolAction: _startToolAction,
    finalizeToolAction: _finalizeToolAction,
    handleTapAction,
    pressMapAt,
  });

  return () => {
    disposeTouch();
    window.removeEventListener('mouseup', onWindowMouseUp);
    window.removeEventListener('blur', onWindowBlur);
    stage.off('mousedown.tools mousemove.tools mouseup.tools click.tools contextmenu.tools');
  };
}

function _startToolAction(mr, x, y) {
  if (mr.activeTool === 'erase') return _eraseAt(mr, x, y);
  if (mr.activeTool === 'light') return placeLightAt(mr, x, y);
  if (mr.activeTool === 'pin') return placePinAt(mr, x, y);
  if (mr.activeTool === 'connect') return connectPinAt(mr, x, y);
  if (mr.activeTool === 'measure') return beginMeasure(mr, { x, y });
  if (mr.activeTool === 'wall' && !drawsDoorsSignal.value && _toggleDoorAt(mr, x, y)) return;
  if (isFogBrushTool(mr.activeTool)) beginFogBrush(mr, x, y);
  strokeBegin({ x, y }, { track: mr.activeTool === 'pencil' });
}

export function placePinAt(mr, x, y) {
  if (!mr.state?.isGM?.()) return;
  const px = mr.state.map?.cell_px || 40;
  const { col, row } = clampToMap(mr.state.map, x / px, y / px);
  mr.showPinForm?.(col, row);
}

export async function placeLightAt(mr, x, y) {
  if (!mr.state?.isGM?.()) return;
  const light = buildLight(mr, x, y);
  if (!light) return;
  await mr.state.addLight(light).catch(showErrorNotification);
  mr.render?.();
}

function _toggleDoorAt(mr, x, y) {
  if (!drawsGmView(mr) || !mr.state.walls) return false;
  const hit = wallAt({ walls: onOpenMap(mr, mr.state.walls), x, y });
  if (!hit) return false;
  if (hit.is_portal) setDoorOpen(mr.state, hit, !hit.is_open);
  else mr.state.updateWall(hit.id, { blocks_sight: !hit.blocks_sight }).catch(showErrorNotification);
  return true;
}

/** `second`: taps drew it. */
async function _finalizeToolAction(mr, second = false) {
  const { start, current, pencilPoints } = strokeFinish();
  if (mr._fogBrush) {
    await commitFogBrush(mr);
    return;
  }
  if (mr.activeTool === 'wall') {
    if (mr.state?.isGM?.()) {
      const wall = buildWall(mr, start, current);
      if (wall && drawsDoorsSignal.value) await mr.state.addDoor(asDoor(wall)).catch(showErrorNotification);
      else if (wall) await mr.state.addWall(wall).catch(showErrorNotification);
    }
  } else if (mr.activeTool.startsWith('template-')) {
    if (mr.state.canDraw()) {
      const tpl = buildTemplate(mr, start, current);
      if (tpl) await mr.state.addTemplate(tpl).catch(showErrorNotification);
    }
  } else if (mr.activeTool === 'measure') {
    endMeasure(mr, current, second);
  } else if (mr.state.canDraw() && (mr.activeTool === 'pencil' || !isTap(mr, start, current))) {
    const s = buildStroke(mr, start, current, pencilPoints);
    if (s) await mr.state.addDrawing(s).catch(showErrorNotification);
  }
  mr.render();
}

async function _eraseAt(mr, x, y) {
  const mapId = mr.state.activeMapId;
  const hit = mr.state.drawings.find((s) => s.map_id === mapId && mr.state.canRemoveMark(s) && strokeHitTest(s, x, y));
  if (hit) return mr.state.removeDrawing(hit.id).catch(showErrorNotification);
  const isGM = mr.state.isGM();
  const cellPx = mr.state.map?.cell_px || 40;
  const wallHit = isGM && wallAt({ walls: onOpenMap(mr, mr.state.walls), x, y });
  if (wallHit) return mr.state.removeWall(wallHit.id);
  const removable = new Map([...onOpenMap(mr, mr.state.templates)].filter(([, t]) => mr.state.canRemoveMark(t)));
  const tplHit = templateAt({ templates: removable, x, y, cellPx });
  if (tplHit) return mr.state.removeTemplate(tplHit.id).catch(showErrorNotification);
  if (!isGM) return;
  const lightHit = lightAt({ lights: onOpenMap(mr, mr.state.lights), x, y, cellPx });
  if (lightHit) return mr.state.removeLight(lightHit.id);
  const pathHit = pathAt({ paths: mr.state.paths, pins: mr.state.pins, mapId, cellPx, x, y });
  if (pathHit) return mr.state.removePath(pathHit.id).catch(showErrorNotification);
}
