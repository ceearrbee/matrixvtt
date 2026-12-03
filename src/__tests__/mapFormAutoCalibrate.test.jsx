/**
 * Saving a new map that has an image drops the GM straight into grid
 * calibration. A map with no image has no grid to fit, so it does not.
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
    updateMapPanel: vi.fn(),
    state: {
      isGM: () => true,
      maps: new Map([['m1', MAP]]),
      activeMapId: 'm1', roomMapId: 'm1', map: MAP,
      settings: { grid_type: gridType },
      previewMap: vi.fn((id) => { ui.state.activeMapId = id; }),
      createMap: vi.fn().mockResolvedValue('m2'),
    },
  });
  mapRenderer.state = ui.state;
  return ui;
}

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  document.body.innerHTML = '';
  mapsSignal.value = new Map([['m1', MAP]]);
  roomMapIdSignal.value = 'm1';
  gridCalibrationSignal.value = null;
  oneShotMapModeSignal.value = null;
});
afterEach(() => { closeAllOpenModals(); });

async function saveNewMap(ui, { source, url }) {
  await act(async () => { openMapsPanel(ui, '__new__'); await settle(); });
  fireEvent.change(document.getElementById('map-source-type'), { target: { value: source } });
  if (url) fireEvent.input(document.getElementById('map-url'), { target: { value: url } });
  await act(async () => { fireEvent.submit(document.getElementById('map-form')); await settle(); });
}

describe('new map with an image', () => {
  it('starts grid calibration on the new map', async () => {
    const ui = makeUi();
    await saveNewMap(ui, { source: 'url', url: 'https://example.test/cave.png' });
    expect(ui.state.createMap).toHaveBeenCalledTimes(1);
    expect(document.getElementById('maps-panel-modal')).toBeNull();
    expect(ui.state.previewMap).toHaveBeenCalledWith('m2');
    expect(gridCalibrationSignal.value).toEqual({ mapId: 'm2', box: null });
  });

  it('stays quiet in a room that cannot calibrate', async () => {
    const ui = makeUi({ gridType: 'hex_pointy' });
    await saveNewMap(ui, { source: 'url', url: 'https://example.test/cave.png' });
    expect(ui.state.createMap).toHaveBeenCalledTimes(1);
    expect(gridCalibrationSignal.value).toBeNull();
    expect(ui._toast).not.toHaveBeenCalled();
  });
});

describe('new map without an image', () => {
  it('saves and does not start calibration', async () => {
    const ui = makeUi();
    await saveNewMap(ui, { source: 'none' });
    expect(ui.state.createMap).toHaveBeenCalledTimes(1);
    expect(gridCalibrationSignal.value).toBeNull();
  });
});
