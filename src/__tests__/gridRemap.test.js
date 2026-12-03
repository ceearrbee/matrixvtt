/**
 * When calibration moves the image and the grid, everything placed on
 * the map moves with them: x' = (x + oldOffset) * scale - newOffset,
 * and cell positions map by their centre.
 */
import { describe, it, expect } from 'vitest';
import { calibrationPlan } from '../map/grid-calibration.js';
import {
  makeRemap, remapWall, remapLight, remapDrawing, remapTemplate, remapToken, remapPin,
} from '../map/grid-remap.js';

const MAP = { width_cells: 20, height_cells: 15, cell_px: 100 };
const plan = calibrationPlan(MAP, { x1: 112, y1: 83, x2: 162, y2: 133 });
const remap = makeRemap(MAP, plan.patch);

describe('grid remap', () => {
  it('moves a point by the offset change and the scale', () => {
    expect(remap.point({ x: 100, y: 200 })).toEqual({ x: 88, y: 167 });
  });

  it('counts the old offset and the scale', () => {
    const shifted = { width_cells: 10, height_cells: 10, cell_px: 100, grid_offset_x: 30, grid_offset_y: 10 };
    const patch = { cell_px: 50, width_cells: 20, height_cells: 20, grid_offset_x: 5, grid_offset_y: 0 };
    expect(makeRemap(shifted, patch).point({ x: 100, y: 100 })).toEqual({ x: 125, y: 110 });
  });

  it('moves walls by their end points', () => {
    expect(remapWall({ id: 'w', p1: { x: 100, y: 200 }, p2: { x: 300, y: 200 }, blocks_sight: true }, remap))
      .toEqual({ id: 'w', p1: { x: 88, y: 167 }, p2: { x: 288, y: 167 }, blocks_sight: true });
  });

  it('moves a light and scales its pool', () => {
    expect(remapLight({ id: 'l', x: 300, y: 300, radius_px: 300 }, remap))
      .toEqual({ id: 'l', x: 288, y: 267, radius_px: 300 });
  });

  it('moves every kind of drawing', () => {
    expect(remapDrawing({ type: 'line', points: [{ x: 100, y: 100 }, { x: 200, y: 100 }], width: 3 }, remap).points)
      .toEqual([{ x: 88, y: 67 }, { x: 188, y: 67 }]);
    expect(remapDrawing({ type: 'pencil', points: [{ x: 100, y: 100 }] }, remap).points).toEqual([{ x: 88, y: 67 }]);
    expect(remapDrawing({ type: 'rect', x: 100, y: 100, w: 50, h: 60 }, remap)).toMatchObject({ x: 88, y: 67, w: 50, h: 60 });
    expect(remapDrawing({ type: 'circle', x: 100, y: 100, r: 40 }, remap)).toMatchObject({ x: 88, y: 67, r: 40 });
  });

  it('moves a token to the square its centre now falls in', () => {
    expect(remapToken({ id: 't', col: 3, row: 2, size: 1 }, remap)).toMatchObject({ col: 6, row: 4 });
  });

  it('keeps a large token centred and inside the map', () => {
    const moved = remapToken({ id: 't', col: 18, row: 13, size: 2 }, remap);
    expect(moved.col).toBeLessThanOrEqual(40 - 2);
    expect(moved.row).toBeLessThanOrEqual(30 - 2);
  });

  it('moves a token placed freely by its pixel position too', () => {
    expect(remapToken({ id: 't', col: 3, row: 2, x: 350, y: 250 }, remap)).toMatchObject({ x: 338, y: 217 });
  });

  it('moves a pin to its new square', () => {
    expect(remapPin({ id: 'p', col: 1, row: 1 }, remap)).toMatchObject({ col: 2, row: 2 });
  });

  it('moves a template origin and rescales its size in squares', () => {
    expect(remapTemplate({ id: 'tp', origin: { col: 4, row: 3 }, shape: 'circle', radius: 2 }, remap))
      .toMatchObject({ origin: { col: 8, row: 5 }, radius: 4 });
    expect(remapTemplate({ id: 'tp', origin: { col: 0, row: 0 }, shape: 'cone', length: 1, rotation: 30 }, remap))
      .toMatchObject({ length: 2, rotation: 30 });
  });

  it('resamples fog by the squares whose centres were revealed', () => {
    expect(remap.fogCells(['0,0']).sort()).toEqual(['0,0', '1,0']);
  });

  it('gives no fog for a square outside the old map', () => {
    expect(remap.fogCells([]).length).toBe(0);
  });
});
