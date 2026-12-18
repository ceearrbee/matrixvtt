/** What a look can give the map: solid fog colour, a name outline and a shadow at the map's edge. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readThemeColors } from '../map/theme-colors.js';
import { paintFog } from '../map/layers/fog.js';
import { paintMapEdge } from '../map/layers/grid.js';
import { outlineName } from '../map/layers/token-group.js';

const map = { width_cells: 4, height_cells: 2, cell_px: 40 };
const player = (colors) => ({ zoom: 2, _colors: colors, state: { isGM: () => false, map, fog: { mode: 'hidden', revealed: [] } } });

function recorder() {
  const rects = [];
  return { rects, fillStyle: '', beginPath() {}, rect() {}, fill() {}, fillRect(...r) { rects.push(r); } };
}

afterEach(() => vi.restoreAllMocks());

describe('map colours of a look', () => {
  it('keeps black fog, plain names and no edge when the look sets nothing', () => {
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue(/** @type {any} */ ({ getPropertyValue: () => '' }));
    expect(readThemeColors()).toMatchObject({ fog: 'rgba(0, 0, 0, 1)', labelOutline: '', edgeShadow: '' });
  });

  it('paints player fog in the colour of the look', () => {
    const ctx = recorder();
    paintFog(ctx, player({ fog: '#2b2d2f' }));
    expect(ctx.fillStyle).toBe('#2b2d2f');
  });

  it('paints the edge shadow outside the map only', () => {
    const ctx = recorder();
    paintMapEdge(ctx, player({ edgeShadow: 'rgba(0, 0, 0, 0.1)' }));
    expect(ctx.rects.length).toBeGreaterThan(0);
    for (const [x, y] of ctx.rects) expect(x >= 160 || y >= 80).toBe(true);
  });

  it('paints no edge without a colour', () => {
    const ctx = recorder();
    paintMapEdge(ctx, player({ edgeShadow: '' }));
    expect(ctx.rects).toEqual([]);
  });

  it('outlines a token name only when the look asks', () => {
    const name = { strokeEnabled: vi.fn(), stroke: vi.fn(), strokeWidth: vi.fn() };
    outlineName(name, '', 2);
    expect(name.strokeEnabled).toHaveBeenLastCalledWith(false);
    outlineName(name, 'black', 2);
    expect(name.strokeEnabled).toHaveBeenLastCalledWith(true);
    expect(name.strokeWidth).toHaveBeenLastCalledWith(1.5);
  });
});
