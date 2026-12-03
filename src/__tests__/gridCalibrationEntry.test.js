/**
 * The way into grid calibration from the map form: the map being edited
 * goes on screen (as a preview if players are elsewhere), the Maps window
 * closes so the canvas takes the drag, and the mode arms.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { beginGridCalibration } from '../map/actions/grid-calibration.js';
import { gridCalibrationSignal, oneShotMapModeSignal } from '../state/ui-signals.js';

function makeUi({ activeMapId = 'm1', gridType = 'square' } = {}) {
  const mapRenderer = {
    state: null,
    startAreaSelection: vi.fn((mode) => { oneShotMapModeSignal.value = { kind: 'area', mode }; }),
    render: vi.fn(),
  };
  const ui = {
    _toast: vi.fn(),
    mapRenderer,
    state: {
      activeMapId,
      isGM: () => true,
      map: { width_cells: 10, height_cells: 10, cell_px: 40 },
      settings: { grid_type: gridType },
      previewMap: vi.fn((id) => { ui.state.activeMapId = id; }),
    },
  };
  mapRenderer.state = ui.state;
  return ui;
}

beforeEach(() => {
  gridCalibrationSignal.value = null;
  oneShotMapModeSignal.value = null;
  document.body.innerHTML = '<div class="modal-overlay" id="maps-panel-modal"></div>';
});

describe('beginGridCalibration', () => {
  it('arms calibration for the map already on screen without previewing', () => {
    const ui = makeUi();
    beginGridCalibration(ui, 'm1');
    expect(ui.state.previewMap).not.toHaveBeenCalled();
    expect(gridCalibrationSignal.value).toEqual({ mapId: 'm1', box: null });
  });

  it('puts another map on screen as a preview first, so players are not moved', () => {
    const ui = makeUi({ activeMapId: 'room-map' });
    beginGridCalibration(ui, 'm2');
    expect(ui.state.previewMap).toHaveBeenCalledWith('m2');
    expect(gridCalibrationSignal.value.mapId).toBe('m2');
  });

  it('closes the Maps window so the drag reaches the canvas', () => {
    beginGridCalibration(makeUi(), 'm1');
    expect(document.querySelector('.modal-overlay')).toBeNull();
  });

  it('refuses a hex room before closing anything or moving the view', () => {
    const ui = makeUi({ activeMapId: 'room-map', gridType: 'hex_flat' });
    expect(beginGridCalibration(ui, 'm2')).toBe(false);
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/square grid/i), 'info');
    expect(document.querySelector('.modal-overlay')).not.toBeNull();
    expect(ui.state.previewMap).not.toHaveBeenCalled();
  });

  it('does nothing before the canvas exists', () => {
    const ui = makeUi();
    ui.mapRenderer = null;
    expect(() => beginGridCalibration(ui, 'm1')).not.toThrow();
    expect(gridCalibrationSignal.value).toBeNull();
  });
});
