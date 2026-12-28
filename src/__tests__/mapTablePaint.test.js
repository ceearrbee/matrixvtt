/** What a look can give the map: solid fog colour, a name outline and a board around the map. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readThemeColors } from '../map/theme-colors.js';
import { paintFog } from '../map/layers/fog.js';
import { paintMapEdge } from '../map/layers/map-edge.js';
import { outlineName } from '../map/layers/token-group.js';

const map = { width_cells: 4, height_cells: 2, cell_px: 40 };
const BOARD = '/table/board.webp';
const boardPicture = { complete: true, naturalWidth: 1080, naturalHeight: 1086 };
const player = (colors, picture = boardPicture) => ({ zoom: 2, _colors: colors, _tokenImages: new Map([[BOARD, picture]]), state: { isGM: () => false, map, fog: { mode: 'hidden', revealed: [] } } });

function recorder() {
  const rects = [];
  const strokeRects = [];
  const pieces = [];
  return {
    rects,
    pieces,
    drawImage(_image, ...r) { pieces.push(r); },
    strokeRects,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    beginPath() {},
    rect() {},
    fill() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect(...r) { rects.push(r); },
    strokeRect(...r) { strokeRects.push(r); },
  };
}

afterEach(() => vi.restoreAllMocks());

describe('map colours of a look', () => {
  it('keeps black fog, plain names and no edge when the look sets nothing', () => {
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue(/** @type {any} */ ({ getPropertyValue: () => '' }));
    expect(readThemeColors()).toMatchObject({ fog: 'rgba(0, 0, 0, 1)', labelOutline: '', mapBoard: '', tokenImage: '', tokenRim: '' });
  });

  it.each(['url("/a/b.webp")', 'url(/a/b.webp)'])('reads the address of a picture from %s', (value) => {
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue(/** @type {any} */ ({ getPropertyValue: (name) => (name === '--table-map-board-image' ? value : 'none') }));
    expect(readThemeColors()).toMatchObject({ mapBoard: '/a/b.webp', tokenImage: '' });
  });

  it('paints player fog in the colour of the look', () => {
    const ctx = recorder();
    paintFog(ctx, player({ fog: '#2b2d2f' }));
    expect(ctx.fillStyle).toBe('#2b2d2f');
  });

  it('lays a board around the map in eight pieces that leave the map free', () => {
    const ctx = recorder();
    paintMapEdge(ctx, player({ mapBoard: BOARD }));
    expect(ctx.pieces).toHaveLength(8);
    for (const [, , , , x, y, w, h] of ctx.pieces) expect(x + w <= 0 || y + h <= 0 || x >= 160 || y >= 80).toBe(true);
  });

  it('keeps the board equally wide on the screen at every zoom', () => {
    const left = (zoom) => {
      const ctx = recorder();
      paintMapEdge(ctx, { ...player({ mapBoard: BOARD }), zoom });
      return -Math.min(...ctx.pieces.map((p) => p[4])) * zoom;
    };
    expect(left(0.5)).toBeCloseTo(left(3));
  });

  it.each([['a look without a board', ''], ['a board that is loading', BOARD]])('paints no board for %s', (_when, mapBoard) => {
    const ctx = recorder();
    paintMapEdge(ctx, player({ mapBoard }, { complete: false, naturalWidth: 0 }));
    expect(ctx.pieces).toEqual([]);
    expect(ctx.strokeRects).toEqual([]);
  });

  it('paints a crisp map perimeter border when edgeBorder is set', () => {
    const ctx = recorder();
    paintMapEdge(ctx, player({ edgeBorder: 'rgba(0, 0, 0, 0.3)' }));
    expect(ctx.strokeRects).toEqual([[0, 0, 160, 80]]);
    expect(ctx.strokeStyle).toBe('rgba(0, 0, 0, 0.3)');
    expect(ctx.lineWidth).toBe(0.5);
  });

  it('folds the map inside its edges when the look has crease colours', () => {
    const ctx = recorder();
    paintMapEdge(ctx, player({ edgeBorder: 'grey', creaseLight: 'white', creaseDark: 'black' }));
    const creases = ctx.rects;
    expect(creases).toHaveLength(4);
    for (const [x, y, w, h] of creases) expect(x >= 0 && y >= 0 && x + w <= 160 && y + h <= 80).toBe(true);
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
