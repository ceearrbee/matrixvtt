/**
 * Grid calibration mode. The GM drags a box over one grid square; the
 * grid layer previews the grid that box describes, and Apply writes the
 * new cell size and offset to the map. The math is in
 * `src/map/grid-calibration.js`; the banner is `GridCalibrationBanner`.
 */

import { MARQUEE_MODES } from '../../utils/ui-constants.js';
import { gridCalibrationSignal } from '../../state/ui-signals.js';
import { gridTypeOf } from '../../utils/grid-coords.js';
import { describeError } from '../../utils/errorHandling.js';
import { calibrationPlan } from '../grid-calibration.js';
import { cancelOneShotMapMode } from '../one-shot-mode.js';
import { closeAllModals } from '../../utils/modal-helpers.js';

// A press that barely moved is a click, not a box.
const MIN_BOX_PX = 4;

/** Why this room cannot calibrate its grid, or null. Reads the room's grid shape. */
export function calibrationRefusal(state) {
  if (!state.isGM?.()) return 'Only the GM can calibrate the grid.';
  if (gridTypeOf(state) !== 'square') {
    return 'Grid calibration needs a square grid. Change the grid shape in the room settings first.';
  }
  return null;
}

export function startGridCalibration(mr) {
  const refusal = calibrationRefusal(mr.state);
  if (refusal) {
    if (mr.state.isGM?.()) mr._toast?.(refusal, 'info');
    return false;
  }
  mr.startAreaSelection(MARQUEE_MODES.CALIBRATE);
  gridCalibrationSignal.value = { mapId: mr.state.activeMapId, box: null };
  return true;
}

/**
 * The way in from the map form. The map being calibrated has to be the
 * one on screen, so another map goes up as a preview and players stay
 * where they are. The Maps window closes so the drag reaches the canvas.
 */
export function beginGridCalibration(ui, mapId) {
  if (!ui.mapRenderer) return false;
  const refusal = calibrationRefusal(ui.state);
  if (refusal) {
    ui._toast?.(refusal, 'info');
    return false;
  }
  closeAllModals();
  if (mapId && mapId !== ui.state.activeMapId) ui.state.previewMap(mapId);
  return startGridCalibration(ui.mapRenderer);
}

/** Calibration offered after a save, so a room that cannot calibrate hears nothing. */
export function calibrateNewMap(ui, mapId) {
  if (!mapId || calibrationRefusal(ui.state)) return false;
  return beginGridCalibration(ui, mapId);
}

/** Keep the dragged box for the map it was drawn on, and stay armed for another try. */
export function recordCalibrationBox(mr, rect) {
  mr.areaSelectionStart = mr.areaSelectionCurrent = null;
  mr._suppressNextClick = true;
  const size = Math.max(Math.abs(rect.x2 - rect.x1), Math.abs(rect.y2 - rect.y1));
  if (size >= MIN_BOX_PX) gridCalibrationSignal.value = { mapId: mr.state.activeMapId, box: rect };
  mr.render?.();
}

export function cancelGridCalibration(ui) {
  cancelOneShotMapMode(ui);
  gridCalibrationSignal.value = null;
}

export async function applyGridCalibration(ui) {
  const { mapId, box } = gridCalibrationSignal.value ?? {};
  const map = ui.state.maps.get(mapId);
  if (!box || !map) return false;
  const plan = calibrationPlan(map, box);
  if (!plan.ok) {
    ui._toast?.(plan.message, 'info');
    return false;
  }
  try {
    await ui.state.calibrateMapGrid(mapId, plan.patch);
  } catch (err) {
    ui._toast?.(describeError('Could not save the grid', err), 'error');
    return false;
  }
  cancelGridCalibration(ui);
  ui._toast?.('Grid saved.', 'success');
  return true;
}
