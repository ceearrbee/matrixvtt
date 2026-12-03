/**
 * Grid calibration math: a box dragged over one grid square becomes a
 * cell size and an offset. The plan keeps the image the size it is, and
 * refuses a box that would stretch it.
 */
import { describe, it, expect } from 'vitest';
import { normaliseOffset, boxToGrid, calibrationPlan } from '../map/grid-calibration.js';
import { MAP_BOUNDS } from '../utils/schemas/world.js';

describe('normaliseOffset', () => {
  it('keeps an offset smaller than the cell', () => {
    expect(normaliseOffset(12, 40)).toBe(12);
  });

  it('wraps an offset of a whole cell or more', () => {
    expect(normaliseOffset(40, 40)).toBe(0);
    expect(normaliseOffset(95, 40)).toBe(15);
  });

  it('wraps a negative offset forward', () => {
    expect(normaliseOffset(-5, 40)).toBe(35);
  });

  it('rounds to whole pixels', () => {
    expect(normaliseOffset(12.6, 40)).toBe(13);
  });

  it('treats a missing value as zero', () => {
    expect(normaliseOffset(undefined, 40)).toBe(0);
    expect(normaliseOffset(Number.NaN, 40)).toBe(0);
  });
});

describe('boxToGrid', () => {
  it('takes the cell size from the box and the offset from its corner', () => {
    expect(boxToGrid({ x1: 112, y1: 83, x2: 182, y2: 153 })).toEqual({ cellPx: 70, offsetX: 42, offsetY: 13 });
  });

  it('reads a box dragged up and to the left the same way', () => {
    expect(boxToGrid({ x1: 182, y1: 153, x2: 112, y2: 83 })).toEqual({ cellPx: 70, offsetX: 42, offsetY: 13 });
  });

  it('averages a box that is not quite square', () => {
    expect(boxToGrid({ x1: 0, y1: 0, x2: 68, y2: 72 }).cellPx).toBe(70);
  });

  it('keeps the preview cell size inside the map bounds', () => {
    expect(boxToGrid({ x1: 0, y1: 0, x2: 4, y2: 4 }).cellPx).toBe(MAP_BOUNDS.cellPx.min);
    expect(boxToGrid({ x1: 0, y1: 0, x2: 900, y2: 900 }).cellPx).toBe(MAP_BOUNDS.cellPx.max);
  });
});

describe('calibrationPlan', () => {
  const map = { width_cells: 20, height_cells: 15, cell_px: 100 };
  const box = (x1, y1, side) => ({ x1, y1, x2: x1 + side, y2: y1 + side });

  it('sets the cell size, the cell counts and the offset', () => {
    const plan = calibrationPlan(map, box(112, 83, 50));
    expect(plan.ok).toBe(true);
    expect(plan.patch).toEqual({
      cell_px: 50, width_cells: 40, height_cells: 30, grid_offset_x: 12, grid_offset_y: 33,
    });
  });

  it('reports the grid it would make, for the banner', () => {
    const plan = calibrationPlan(map, box(0, 0, 25));
    expect(plan).toMatchObject({ cellPx: 25, width: 80, height: 60 });
  });

  it('counts the offset the map already has', () => {
    const shifted = { ...map, grid_offset_x: 30, grid_offset_y: 10 };
    const plan = calibrationPlan(shifted, box(10, 5, 100));
    expect(plan.patch).toMatchObject({ cell_px: 100, grid_offset_x: 40, grid_offset_y: 15 });
  });

  it('refuses a size that would stretch the image more than 1%', () => {
    const plan = calibrationPlan(map, box(0, 0, 70));
    expect(plan.ok).toBe(false);
    expect(plan.message).toMatch(/70 px square does not fit the map evenly/);
    expect(plan.message).toMatch(/stretch it by 2%/);
  });

  it('accepts a size that fits within 1%', () => {
    expect(calibrationPlan({ width_cells: 50, height_cells: 50, cell_px: 100 }, box(0, 0, 51)).ok).toBe(true);
  });

  it('refuses when the cell count would pass the limit instead of clamping', () => {
    const plan = calibrationPlan({ width_cells: 80, height_cells: 60, cell_px: 50 }, box(0, 0, 30));
    expect(plan.ok).toBe(false);
    expect(plan.message).toMatch(/squares across/);
    expect(plan.message).toMatch(String(MAP_BOUNDS.cells.max));
  });

  it('refuses a box smaller or larger than a square can be', () => {
    expect(calibrationPlan(map, box(0, 0, 4)).message).toMatch(/between 10 and 100 pixels/);
    expect(calibrationPlan(map, box(0, 0, 150)).message).toMatch(/between 10 and 100 pixels/);
  });
});
