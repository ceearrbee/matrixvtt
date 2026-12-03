/**
 * The banner that guides grid calibration: what to drag, what the box
 * measured, and the Apply and Cancel buttons.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/preact';
import { h } from 'preact';
import { gridCalibrationSignal } from '../state/ui-signals.js';
import { activeMapIdSignal } from '../state/signals.js';
import { GridCalibrationBanner } from '../ui/GridCalibrationBanner.jsx';

const MAP = { width_cells: 20, height_cells: 15, cell_px: 100 };

function makeUi() {
  return {
    mapRenderer: { areaSelectionMode: null, cancelAreaSelection: vi.fn(), render: vi.fn() },
    _toast: vi.fn(),
    state: {
      maps: new Map([['m1', MAP]]), activeMapId: 'm1',
      calibrateMapGrid: vi.fn().mockResolvedValue(undefined),
    },
  };
}

beforeEach(() => {
  gridCalibrationSignal.value = null;
  activeMapIdSignal.value = 'm1';
});

describe('GridCalibrationBanner', () => {
  it('shows nothing when no calibration is running', () => {
    const { container } = render(h(GridCalibrationBanner, { ui: makeUi() }));
    expect(container.querySelector('.map-mode-banner')).toBeNull();
  });

  it('shows nothing while another map is on screen', () => {
    gridCalibrationSignal.value = { mapId: 'other', box: null };
    const { container } = render(h(GridCalibrationBanner, { ui: makeUi() }));
    expect(container.querySelector('.map-mode-banner')).toBeNull();
  });

  it('asks for a drag over one square, with Apply waiting for it', () => {
    gridCalibrationSignal.value = { mapId: 'm1', box: null };
    const { container, getByRole } = render(h(GridCalibrationBanner, { ui: makeUi() }));
    expect(container.querySelector('[role="status"]').textContent).toMatch(/drag a box over one grid square/i);
    expect(getByRole('button', { name: 'Apply' }).disabled).toBe(true);
  });

  it('says what the grid will be before Apply: square size, squares across and down, offset', () => {
    gridCalibrationSignal.value = { mapId: 'm1', box: { x1: 112, y1: 83, x2: 162, y2: 133 } };
    const { container, getByRole } = render(h(GridCalibrationBanner, { ui: makeUi() }));
    const text = container.querySelector('[role="status"]').textContent;
    expect(text).toMatch(/40 by 30 squares of 50 px/);
    expect(text).toMatch(/12 px from the left and 33 px from the top/);
    expect(getByRole('button', { name: 'Apply' }).disabled).toBe(false);
  });

  it('shows why a box is refused and keeps Apply off', () => {
    gridCalibrationSignal.value = { mapId: 'm1', box: { x1: 0, y1: 0, x2: 70, y2: 70 } };
    const { container, getByRole } = render(h(GridCalibrationBanner, { ui: makeUi() }));
    expect(container.querySelector('[role="status"]').textContent).toMatch(/does not fit the map evenly/);
    expect(getByRole('button', { name: 'Apply' }).disabled).toBe(true);
  });

  it('applies the box through the grid writer', async () => {
    gridCalibrationSignal.value = { mapId: 'm1', box: { x1: 112, y1: 83, x2: 162, y2: 133 } };
    const ui = makeUi();
    const { getByRole } = render(h(GridCalibrationBanner, { ui }));
    await act(async () => { fireEvent.click(getByRole('button', { name: 'Apply' })); });
    expect(ui.state.calibrateMapGrid).toHaveBeenCalledWith('m1', expect.objectContaining({ cell_px: 50 }));
    expect(gridCalibrationSignal.value).toBeNull();
  });

  it('cancels without saving', () => {
    gridCalibrationSignal.value = { mapId: 'm1', box: { x1: 0, y1: 0, x2: 50, y2: 50 } };
    const ui = makeUi();
    const { getByRole } = render(h(GridCalibrationBanner, { ui }));
    act(() => { fireEvent.click(getByRole('button', { name: 'Cancel' })); });
    expect(ui.state.calibrateMapGrid).not.toHaveBeenCalled();
    expect(gridCalibrationSignal.value).toBeNull();
  });
});
