/**
 * A map's grid offset is a room-state field, so the schema that gates
 * incoming map events has to accept it and bound it.
 */
import { describe, it, expect } from 'vitest';
import { validateMap, MAP_BOUNDS } from '../utils/schemas/world.js';

const base = { width_cells: 10, height_cells: 10, cell_px: 40 };

describe('validateMap grid offset', () => {
  it('accepts a map with no offset, which is every map from before the field', () => {
    expect(validateMap(base)).toBe(true);
  });

  it('accepts an offset inside the bounds', () => {
    expect(validateMap({ ...base, grid_offset_x: 12, grid_offset_y: 0 })).toBe(true);
  });

  it('rejects a negative offset', () => {
    expect(() => validateMap({ ...base, grid_offset_x: -1 })).toThrow(/offset/i);
  });

  it('rejects an offset larger than the biggest cell', () => {
    expect(() => validateMap({ ...base, grid_offset_y: MAP_BOUNDS.gridOffset.max + 1 })).toThrow(/offset/i);
  });

  it('rejects an offset that is not a number', () => {
    expect(() => validateMap({ ...base, grid_offset_x: 'left' })).toThrow(/offset/i);
  });
});
