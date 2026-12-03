/**
 * Calibrate grid from the Maps window respects the window's unsaved
 * changes guard: it asks to save or discard before closing, and a room
 * that cannot calibrate is told so without the window closing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, act } from '@testing-library/preact';
import { openMapsPanel } from '../ui/MapsPanel.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { mapsSignal, roomMapIdSignal } from '../state/signals.js';
import { gridCalibrationSignal, oneShotMapModeSignal } from '../state/ui-signals.js';

const MAP = { name: 'Cave', width_cells: 20, height_cells: 15, cell_px: 100 };

function makeUi({ gridType = 'square' } = {}) {
  const mapRenderer = {
    state: null,
    startAreaSelection: vi.fn((mode) => { oneShotMapModeSignal.value = { kind: 'area', mode }; }),
    render: vi.fn(),
  };
  const ui = /** @type {any} */ ({
    _toast: vi.fn(),
    mapRenderer,
    importUvttFile: vi.fn(),
    updateMapPanel: vi.fn(),
    state: {
      isGM: () => true,
      maps: new Map([['m1', MAP]]),
      activeMapId: 'm1', roomMapId: 'm1', map: MAP,
      settings: { grid_type: gridType },
      previewMap: vi.fn(),
      updateMap: vi.fn().mockResolvedValue(undefined),
    },
  });
  mapRenderer.state = ui.state;
  return ui;
}

const modalOpen = () => document.getElementById('maps-panel-modal') !== null;
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  document.body.innerHTML = '';
  mapsSignal.value = new Map([['m1', MAP]]);
  roomMapIdSignal.value = 'm1';
  gridCalibrationSignal.value = null;
  oneShotMapModeSignal.value = null;
});
afterEach(() => { closeAllOpenModals(); });

async function open(ui) {
  await act(async () => { openMapsPanel(ui, 'm1'); await settle(); });
}

describe('Maps window Calibrate grid', () => {
  it('closes the window and starts calibration when nothing is unsaved', async () => {
    const ui = makeUi();
    await open(ui);
    await act(async () => { fireEvent.click(document.getElementById('calibrate-grid-btn')); await settle(); });
    expect(modalOpen()).toBe(false);
    expect(gridCalibrationSignal.value).toEqual({ mapId: 'm1', box: null });
  });

  it('asks to save or discard first when the form has unsaved changes, and keeps the window open', async () => {
    const ui = makeUi();
    await open(ui);
    const name = document.getElementById('map-name');
    fireEvent.input(name, { target: { value: 'Cave of Echoes' } });
    await act(async () => { fireEvent.click(document.getElementById('calibrate-grid-btn')); await settle(); });
    expect(document.querySelector('[data-choice="save"]')).not.toBeNull();
    expect(document.querySelector('[data-choice="discard"]')).not.toBeNull();
    expect(modalOpen()).toBe(true);
    expect(gridCalibrationSignal.value).toBeNull();
  });

  it('saves the form, then calibrates, when the GM chooses Save first', async () => {
    const ui = makeUi();
    await open(ui);
    fireEvent.input(document.getElementById('map-name'), { target: { value: 'Cave of Echoes' } });
    await act(async () => { fireEvent.click(document.getElementById('calibrate-grid-btn')); await settle(); });
    await act(async () => { fireEvent.click(document.querySelector('[data-choice="save"]')); await settle(); });
    expect(ui.state.updateMap).toHaveBeenCalledWith('m1', expect.objectContaining({ name: 'Cave of Echoes' }));
    expect(modalOpen()).toBe(false);
    expect(gridCalibrationSignal.value).toEqual({ mapId: 'm1', box: null });
  });

  it('drops the changes when the GM chooses Discard', async () => {
    const ui = makeUi();
    await open(ui);
    fireEvent.input(document.getElementById('map-name'), { target: { value: 'Cave of Echoes' } });
    await act(async () => { fireEvent.click(document.getElementById('calibrate-grid-btn')); await settle(); });
    await act(async () => { fireEvent.click(document.querySelector('[data-choice="discard"]')); await settle(); });
    expect(ui.state.updateMap).not.toHaveBeenCalled();
    expect(modalOpen()).toBe(false);
    expect(gridCalibrationSignal.value).toEqual({ mapId: 'm1', box: null });
  });

  it('stays put when the choice is dismissed', async () => {
    const ui = makeUi();
    await open(ui);
    fireEvent.input(document.getElementById('map-name'), { target: { value: 'Cave of Echoes' } });
    await act(async () => { fireEvent.click(document.getElementById('calibrate-grid-btn')); await settle(); });
    await act(async () => { closeAllOpenModals(); await settle(); });
    expect(gridCalibrationSignal.value).toBeNull();
  });

  it('tells a hex room it cannot, without a prompt and without closing the window', async () => {
    const ui = makeUi({ gridType: 'hex_pointy' });
    await open(ui);
    fireEvent.input(document.getElementById('map-name'), { target: { value: 'Cave of Echoes' } });
    await act(async () => { fireEvent.click(document.getElementById('calibrate-grid-btn')); await settle(); });
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/square grid/i), 'info');
    expect(document.querySelector('[data-choice]')).toBeNull();
    expect(modalOpen()).toBe(true);
  });
});
