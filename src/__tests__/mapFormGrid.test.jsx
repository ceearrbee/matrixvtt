/**
 * Map form grid fields: plain labels, the grid offset, the fog a new
 * map starts with, and the way into grid calibration.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { MapFormPanel } from '../ui/MapForm.jsx';
import { submitMapForm } from '../ui/MapsPanel.jsx';

function makeUi(settings = {}) {
  return {
    _toast: vi.fn(),
    state: {
      isGM: () => true,
      settings,
      updateMap: vi.fn().mockResolvedValue(undefined),
      createMap: vi.fn().mockResolvedValue('m2'),
    },
  };
}

const MAP = { name: 'Keep', width_cells: 10, height_cells: 12, cell_px: 40 };

function mount({ isNewMode = false, selectedMap = MAP, ui = makeUi(), onCalibrate = () => {} } = {}) {
  return render(h(MapFormPanel, {
    ui, selectedMap: isNewMode ? null : selectedMap, isNewMode,
    selectedId: isNewMode ? '__new__' : 'm1', onSaved: () => {}, onCancel: () => {}, onCalibrate, submit: () => {},
  }));
}

describe('map form grid labels', () => {
  it('asks for the grid cell size in pixels', () => {
    const { container } = mount();
    expect(container.querySelector('label[for="map-cell-px"]').textContent).toBe('Grid cell size (pixels)');
  });

  it('shows the offset fields with the map values and a help line each', () => {
    const { container } = mount({ selectedMap: { ...MAP, grid_offset_x: 12, grid_offset_y: 5 } });
    const x = container.querySelector('#map-grid-offset-x');
    const y = container.querySelector('#map-grid-offset-y');
    expect(x.value).toBe('12');
    expect(y.value).toBe('5');
    expect(container.querySelector(`#${x.getAttribute('aria-describedby')}`).textContent).toMatch(/left edge/i);
    expect(container.querySelector(`#${y.getAttribute('aria-describedby')}`).textContent).toMatch(/top edge/i);
  });

  it('starts the offset at zero on a map without one', () => {
    const { container } = mount();
    expect(container.querySelector('#map-grid-offset-x').value).toBe('0');
  });

  it('leaves the grid shape to the room setting, with no per-map shape field', () => {
    const { container } = mount({ selectedMap: { ...MAP, grid_type: 'hex_flat' }, ui: makeUi({ grid_type: 'square' }) });
    expect(container.querySelector('#map-grid-type')).toBeNull();
  });
});

describe('map form fog at start', () => {
  it('offers Hidden and Revealed on a new map, Hidden first', () => {
    const { container } = mount({ isNewMode: true });
    const select = container.querySelector('#map-fog-start');
    expect([...select.options].map((o) => o.textContent)).toEqual(['Hidden', 'Revealed']);
    expect(select.value).toBe('hidden');
    expect(container.querySelector('label[for="map-fog-start"]').textContent).toBe('Fog at start');
  });

  it('is not offered when editing, because fog changes only at creation', () => {
    const { container } = mount();
    expect(container.querySelector('#map-fog-start')).toBeNull();
  });
});

describe('map form calibrate grid', () => {
  it('starts calibration for the map being edited', () => {
    const onCalibrate = vi.fn();
    const { getByRole } = mount({ onCalibrate });
    fireEvent.click(getByRole('button', { name: 'Calibrate grid' }));
    expect(onCalibrate).toHaveBeenCalledWith('m1');
  });

  it('waits until a new map is saved, since there is no map to measure yet', () => {
    const { queryByRole } = mount({ isNewMode: true });
    expect(queryByRole('button', { name: 'Calibrate grid' })).toBeNull();
  });
});

function makeModal({ offsetX = '', offsetY = '', fog = null, cellPx = '40' } = {}) {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <div class="modal-content">
      <input id="map-name" value="Keep" />
      <select id="map-source-type"><option value="none">None</option></select>
      <input id="map-url" value="" />
      <input id="map-width" value="10" />
      <input id="map-height" value="12" />
      <input id="map-cell-px" value="${cellPx}" />
      <input id="map-grid-offset-x" value="${offsetX}" />
      <input id="map-grid-offset-y" value="${offsetY}" />
      <select id="map-grid-type"><option value="square">Square</option></select>
      <select id="map-env-tint"><option value="">None</option></select>
      ${fog ? `<select id="map-fog-start"><option value="hidden">Hidden</option><option value="revealed">Revealed</option></select>` : ''}
    </div>`;
  const modal = wrapper.querySelector('.modal-content');
  if (fog) modal.querySelector('#map-fog-start').value = fog;
  return modal;
}

describe('submitMapForm grid offset and fog', () => {
  let ui;
  beforeEach(() => { ui = makeUi(); });

  it('saves the offset as typed', async () => {
    await submitMapForm(ui, makeModal({ offsetX: '12', offsetY: '5' }), 'm1');
    expect(ui.state.updateMap).toHaveBeenCalledWith('m1', expect.objectContaining({ grid_offset_x: 12, grid_offset_y: 5 }));
  });

  it('wraps an offset that is a whole cell or more', async () => {
    await submitMapForm(ui, makeModal({ offsetX: '95', offsetY: '40' }), 'm1');
    expect(ui.state.updateMap).toHaveBeenCalledWith('m1', expect.objectContaining({ grid_offset_x: 15, grid_offset_y: 0 }));
  });

  it('does not write a grid shape onto the map', async () => {
    await submitMapForm(ui, makeModal(), 'm1');
    expect(ui.state.updateMap.mock.calls[0][1]).not.toHaveProperty('grid_type');
  });

  it('saves a blank offset as zero', async () => {
    await submitMapForm(ui, makeModal(), 'm1');
    expect(ui.state.updateMap).toHaveBeenCalledWith('m1', expect.objectContaining({ grid_offset_x: 0, grid_offset_y: 0 }));
  });

  it('keeps the fog choice out of the saved map and hands it to createMap', async () => {
    await submitMapForm(ui, makeModal({ fog: 'revealed' }), '__new__');
    const [config, options] = ui.state.createMap.mock.calls[0];
    expect(config).not.toHaveProperty('fog_start');
    expect(options).toEqual({ fogStart: 'revealed' });
  });

  it('starts fog hidden when the choice is left alone', async () => {
    await submitMapForm(ui, makeModal({ fog: 'hidden' }), '__new__');
    expect(ui.state.createMap.mock.calls[0][1]).toEqual({ fogStart: 'hidden' });
  });
});
