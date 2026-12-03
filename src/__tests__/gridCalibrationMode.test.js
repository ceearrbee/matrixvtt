/**
 * Grid calibration mode: arming it, recording the dragged box, and
 * applying or cancelling it. The math lives in gridCalibration.test.js.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { gridCalibrationSignal, oneShotMapModeSignal } from '../state/ui-signals.js';
import { MARQUEE_MODES } from '../utils/ui-constants.js';
import {
  startGridCalibration, applyGridCalibration, cancelGridCalibration,
} from '../map/actions/grid-calibration.js';
import { completeAreaSelection } from '../map/actions/marquee.js';
import { cancelOneShotMapMode } from '../map/one-shot-mode.js';

const MAP = { width_cells: 20, height_cells: 15, cell_px: 100, name: 'Cave' };

function makeMr({ isGM = true, gridType = 'square' } = {}) {
  const mr = {
    areaSelectionMode: null, areaSelectionStart: null, areaSelectionCurrent: null,
    state: { isGM: () => isGM, activeMapId: 'm1', map: MAP, settings: { grid_type: gridType } },
    _toast: vi.fn(), render: vi.fn(),
    cancelAreaSelection: vi.fn(),
  };
  mr.startAreaSelection = (mode) => {
    mr.areaSelectionMode = mode;
    oneShotMapModeSignal.value = { kind: 'area', mode };
  };
  return mr;
}

beforeEach(() => {
  gridCalibrationSignal.value = null;
  oneShotMapModeSignal.value = null;
});

describe('startGridCalibration', () => {
  it('arms the drag for the viewed map', () => {
    const mr = makeMr();
    expect(startGridCalibration(mr)).toBe(true);
    expect(mr.areaSelectionMode).toBe(MARQUEE_MODES.CALIBRATE);
    expect(gridCalibrationSignal.value).toEqual({ mapId: 'm1', box: null });
  });

  it('is for the GM only', () => {
    const mr = makeMr({ isGM: false });
    expect(startGridCalibration(mr)).toBe(false);
    expect(gridCalibrationSignal.value).toBeNull();
  });

  it('says why a hex grid cannot be calibrated', () => {
    const mr = makeMr({ gridType: 'hex_flat' });
    expect(startGridCalibration(mr)).toBe(false);
    expect(mr._toast).toHaveBeenCalledWith(expect.stringMatching(/square grid/i), 'info');
    expect(mr.areaSelectionMode).toBeNull();
  });
});

describe('recording the box', () => {
  function drag(mr, from, to) {
    mr.areaSelectionStart = from;
    mr.areaSelectionCurrent = to;
    return completeAreaSelection(mr);
  }

  it('keeps the dragged box and stays armed for another try', async () => {
    const mr = makeMr();
    startGridCalibration(mr);
    await drag(mr, { x: 10, y: 20 }, { x: 80, y: 90 });
    expect(gridCalibrationSignal.value.box).toEqual({ x1: 10, y1: 20, x2: 80, y2: 90 });
    expect(mr.areaSelectionMode).toBe(MARQUEE_MODES.CALIBRATE);
    expect(mr.areaSelectionStart).toBeNull();
  });

  it('replaces the box when the GM drags again', async () => {
    const mr = makeMr();
    startGridCalibration(mr);
    await drag(mr, { x: 10, y: 20 }, { x: 80, y: 90 });
    await drag(mr, { x: 0, y: 0 }, { x: 50, y: 50 });
    expect(gridCalibrationSignal.value.box).toEqual({ x1: 0, y1: 0, x2: 50, y2: 50 });
  });

  it('ignores a click that never became a drag', async () => {
    const mr = makeMr();
    startGridCalibration(mr);
    await drag(mr, { x: 10, y: 20 }, { x: 11, y: 21 });
    expect(gridCalibrationSignal.value.box).toBeNull();
    expect(mr.areaSelectionMode).toBe(MARQUEE_MODES.CALIBRATE);
  });
});

describe('cancelling', () => {
  it('drops the calibration when Escape ends the one-shot mode', () => {
    const mr = makeMr();
    startGridCalibration(mr);
    expect(cancelOneShotMapMode(mr)).toBe(true);
    expect(gridCalibrationSignal.value).toBeNull();
    expect(mr.areaSelectionMode).toBeNull();
  });

  it('cancelGridCalibration leaves the map untouched', () => {
    const mr = makeMr();
    const ui = { mapRenderer: mr, state: { calibrateMapGrid: vi.fn() } };
    startGridCalibration(mr);
    cancelGridCalibration(ui);
    expect(gridCalibrationSignal.value).toBeNull();
    expect(ui.state.calibrateMapGrid).not.toHaveBeenCalled();
  });
});

describe('applyGridCalibration', () => {
  function makeUi(mr = makeMr()) {
    return {
      mapRenderer: mr, _toast: vi.fn(),
      state: {
        maps: new Map([['m1', MAP]]), activeMapId: 'm1',
        calibrateMapGrid: vi.fn().mockResolvedValue(undefined),
      },
    };
  }

  it('does nothing before a box is drawn', async () => {
    const ui = makeUi();
    startGridCalibration(ui.mapRenderer);
    expect(await applyGridCalibration(ui)).toBe(false);
    expect(ui.state.calibrateMapGrid).not.toHaveBeenCalled();
  });

  it('applies the calibrated grid through the writer that moves the map contents too', async () => {
    const ui = makeUi();
    startGridCalibration(ui.mapRenderer);
    gridCalibrationSignal.value = { mapId: 'm1', box: { x1: 112, y1: 83, x2: 162, y2: 133 } };
    expect(await applyGridCalibration(ui)).toBe(true);
    expect(ui.state.calibrateMapGrid).toHaveBeenCalledWith('m1', {
      cell_px: 50, width_cells: 40, height_cells: 30, grid_offset_x: 12, grid_offset_y: 33,
    });
    expect(gridCalibrationSignal.value).toBeNull();
    expect(ui.mapRenderer.areaSelectionMode).toBeNull();
  });

  it('refuses a box that would stretch the map, and says why, without writing', async () => {
    const ui = makeUi();
    startGridCalibration(ui.mapRenderer);
    gridCalibrationSignal.value = { mapId: 'm1', box: { x1: 0, y1: 0, x2: 70, y2: 70 } };
    expect(await applyGridCalibration(ui)).toBe(false);
    expect(ui.state.calibrateMapGrid).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/does not fit the map evenly/), 'info');
    expect(gridCalibrationSignal.value.box).not.toBeNull();
  });

  it('keeps the box when the save fails so the GM can apply again', async () => {
    const ui = makeUi();
    expectConsoleError(/Could not save the grid/);
    ui.state.calibrateMapGrid.mockRejectedValue(new Error('offline'));
    startGridCalibration(ui.mapRenderer);
    gridCalibrationSignal.value = { mapId: 'm1', box: { x1: 0, y1: 0, x2: 50, y2: 50 } };
    expect(await applyGridCalibration(ui)).toBe(false);
    expect(gridCalibrationSignal.value.box).not.toBeNull();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/Could not save the grid/), 'error');
  });
});
