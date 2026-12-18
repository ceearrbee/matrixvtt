import { describe, it, expect } from 'vitest';
import { dieShape } from '../ui/table/die-shape.js';

describe('dieShape', () => {
  it.each([['4', 3], ['6', 4], ['f', 4], ['8', 4], ['10', 4], ['12', 5]])('d%s has one side per edge and a front face', (sides, edges) => {
    expect(dieShape(sides).facets).toHaveLength(edges + 1);
  });

  it('draws a d20 as nine triangles around a front triangle', () => {
    expect(dieShape('20').facets).toHaveLength(10);
  });

  it('uses the d20 for a die it does not know', () => {
    expect(dieShape('100')).toEqual(dieShape('20'));
  });

  it('lights the side toward the top left and darkens the side away from it', () => {
    const [top, right, bottom, left] = dieShape('6').facets.map((f) => f.light);
    expect(Math.min(top, left)).toBeGreaterThan(0);
    expect(Math.max(right, bottom)).toBeLessThan(0);
  });
});
