/** What a look can give the map: solid fog colour, a name outline and the sheet the map is printed on. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readThemeColors } from '../map/theme-colors.js';
import { paintFog } from '../map/layers/fog.js';
import { paintMapEdge } from '../map/layers/map-edge.js';
import { outlineName } from '../map/layers/token-group.js';

const map = { width_cells: 4, height_cells: 2, cell_px: 40 };
const player = (colors) => ({ zoom: 2, _colors: colors, state: { isGM: () => false, map, fog: { mode: 'hidden', revealed: [] } } });

function recorder() {
  const rects = [];
  const strokeRects = [];
  return {
    rects,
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
    expect(readThemeColors()).toMatchObject({ fog: 'rgba(0, 0, 0, 1)', labelOutline: '', mapSheet: '', tokenImage: '', tokenRim: '' });
  });

  it.each(['url("/a/b.webp")', 'url(/a/b.webp)'])('reads the address of a picture from %s', (value) => {
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue(/** @type {any} */ ({ getPropertyValue: (name) => (name === '--table-token-image' ? value : 'none') }));
    expect(readThemeColors()).toMatchObject({ tokenImage: '/a/b.webp' });
  });

  it('paints player fog in the colour of the look', () => {
    const ctx = recorder();
    paintFog(ctx, player({ fog: '#2b2d2f' }));
    expect(ctx.fillStyle).toBe('#2b2d2f');
  });

  it('reads the paper of a sheet only as a plain colour', () => {
    const sheetOf = (value) => {
      vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue(/** @type {any} */ ({ getPropertyValue: (name) => (name === '--table-map-sheet' ? value : '') }));
      return readThemeColors().mapSheet;
    };
    expect([sheetOf(' #ecebe7'), sheetOf('none')]).toEqual(['#ecebe7', '']);
  });

  it('lays the worn sheet over the map and past its edges, in place of a border', async () => {
    const paper = { paperSheet: vi.fn(() => 'sheet'), drawSheet: vi.fn() };
    vi.doMock('../map/paper-sheet.js', () => paper);
    const mr = { ...player({ mapSheet: '#ecebe7', edgeBorder: 'grey' }), stage: {}, render: vi.fn() };
    const ctx = recorder();
    paintMapEdge(ctx, mr);
    await vi.waitFor(() => expect(mr.render).toHaveBeenCalledOnce());
    paintMapEdge(ctx, mr);
    expect(paper.drawSheet).toHaveBeenCalledExactlyOnceWith(ctx, 'sheet', 4, 2, 40);
    expect(ctx.strokeRects).toEqual([]);
    vi.doUnmock('../map/paper-sheet.js');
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
