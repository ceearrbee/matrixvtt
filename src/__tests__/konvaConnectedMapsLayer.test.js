/** The copies on the stage: who sees them, their fog and trails, and an opening view that shows a part of each. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { MapRenderer } from '../map-renderer.js';
import { paintConnectedMaps } from '../map/layers/connected-maps.js';
import { copiesOnShow } from '../map/copies-on-show.js';
import { paintLinkTrails } from '../map/layers/link-trails.js';
import { copySignature, paintCopyPicture } from '../map/layers/copy-picture.js';
import { drawInkTrail } from '../map/paper-sheet.js';
import { activeMapIdSignal, fogSignal, mapsSignal, pinsSignal } from '../state/signals.js';
import { viewAsPlayerSignal } from '../state/ui-signals.js';

beforeAll(() => {
  const make2d = () => new Proxy({
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  }, {
    get(t, p) { return p in t ? t[p] : () => undefined; },
    set(t, p, v) { t[p] = v; return true; },
  });
  HTMLCanvasElement.prototype.getContext = function () { const c = make2d(); c.canvas = this; return c; };
});

const map = (name) => ({ name, width_cells: 10, height_cells: 10, cell_px: 50 });
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

/** @type {MapRenderer | null} */
let mr = null;
function open({ isGM = true, table = null } = {}) {
  const host = document.createElement('div');
  host.getBoundingClientRect = () => /** @type {any} */ (table ? box(200, 20, 1000, 800) : box(0, 0, 1000, 800));
  if (table) {
    table.className = 'table-surface';
    table.getBoundingClientRect = () => /** @type {any} */ (box(0, 0, 1600, 1000));
    table.append(host);
  }
  mr = new MapRenderer(host, /** @type {any} */ ({
    get map() { return mapsSignal.value.get(activeMapIdSignal.value) ?? null; },
    get activeMapId() { return activeMapIdSignal.value; },
    tokens: new Map(), pins: pinsSignal.value, fog: { mode: 'hidden', revealed: [] }, drawings: [],
    initiative: { active: false, order: [], current_index: 0, round: 0 }, isGM: () => isGM,
  }));
  return mr;
}

function recorder() {
  const calls = { images: [], names: [], outlines: 0 };
  return new Proxy({}, {
    get: (t, p) => {
      if (p === 'calls') return calls;
      if (p === 'drawImage') return (img) => calls.images.push(img);
      if (p === 'fillText') return (text, x, y) => calls.names.push([text, x, y]);
      if (p === 'measureText') return (text) => ({ width: text.length * 9 });
      if (p === 'strokeRect') return () => { calls.outlines++; };
      return t[p] ?? (() => {});
    },
    set: (t, p, v) => { t[p] = v; return true; },
  });
}

beforeEach(() => {
  mapsSignal.value = new Map([['a', map('Keep')], ['b', map('Woods')]]);
  pinsSignal.value = new Map([
    ['out', { map_id: 'a', col: 9, row: 5, target_pin_id: 'back' }],
    ['back', { map_id: 'b', col: 0, row: 5, target_pin_id: 'out' }],
  ]);
  activeMapIdSignal.value = 'a';
});
afterEach(() => {
  mr?.destroy(); mr = null;
  mapsSignal.value = new Map(); pinsSignal.value = new Map(); activeMapIdSignal.value = null; fogSignal.value = new Map(); viewAsPlayerSignal.value = false;
  vi.unstubAllGlobals();
});

const changePin = (id, patch) => { pinsSignal.value = new Map([...pinsSignal.value, [id, { ...pinsSignal.value.get(id), ...patch }]]); };

describe('who sees a connected map', () => {
  it('shows it to a GM, and to players only once its pin says so', () => {
    expect(copiesOnShow(open()).map((c) => c.mapId)).toEqual(['b']);
    viewAsPlayerSignal.value = true;
    expect(copiesOnShow(mr)).toEqual([]);
    mr.destroy();
    viewAsPlayerSignal.value = false;
    expect(copiesOnShow(open({ isGM: false }))).toEqual([]);
    changePin('out', { shows_map: true });
    expect(copiesOnShow(mr).map((c) => c.mapId)).toEqual(['b']);
  });
});

describe('the opening view', () => {
  it('shows the active map and 4 squares of its neighbour', () => {
    open();
    // 10 squares, the gap of 1 and 4 of the neighbour, at 50 px each.
    expect(mr.zoom).toBeCloseTo((1000 / 750) * 0.95);
    expect(mr.panX + 750 * mr.zoom).toBeCloseTo(975);
  });

  it('shows only the active map on a phone', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    open();
    expect(mr.zoom).toBeCloseTo((800 / 500) * 0.95);
  });

  it('makes room when the GM connects a map, until the GM moves the view', () => {
    const pins = pinsSignal.value;
    pinsSignal.value = new Map();
    open();
    const alone = mr.zoom;
    pinsSignal.value = pins;
    expect(mr.zoom).toBeLessThan(alone);
    mr._userFramedViewport = true;
    const { zoom } = mr;
    pinsSignal.value = new Map();
    expect(mr.zoom).toBe(zoom);
  });
});

describe('a canvas as large as the table', () => {
  it('keeps pan and zoom counted from the map window', () => {
    open({ table: document.createElement('div') });
    expect(mr.stage.width()).toBe(1600);
    expect(mr.view).toEqual({ x: 200, y: 20, width: 1000, height: 800 });
    expect(mr.stage.x()).toBeCloseTo(mr.panX + 200);
    expect(mr.stage.content.style.left).toBe('-200px');
  });
});

describe('painting', () => {
  it('names the copy in the first corner the map window shows, and outlines both maps', () => {
    open();
    const copies = copiesOnShow(mr);
    const ctx = recorder();
    const pictures = new Map([['b', { sig: '', canvas: 'picture' }]]);
    paintConnectedMaps(/** @type {any} */ (ctx), mr, copies, pictures);
    expect(ctx.calls.images).toEqual(['picture']);
    expect(ctx.calls.outlines).toBe(2);
    const [[name, x]] = ctx.calls.names;
    expect(name).toBe('Woods');
    expect(x).toBeCloseTo(11 * 50 + 8 / mr.zoom);
  });

  it('shortens a name that is wider than what shows of the copy', () => {
    open();
    const [copy] = copiesOnShow(mr);
    const long = { ...copy, map: { ...copy.map, name: 'The Whispering Woods beyond the river' } };
    const ctx = recorder();
    paintConnectedMaps(/** @type {any} */ (ctx), mr, [long], new Map([['b', { sig: '', canvas: 'picture' }]]));
    expect(ctx.calls.names[0][0]).toMatch(/^The Whisp.*…$/);
  });

  it('leaves a map without neighbours as it was', () => {
    open();
    const ctx = recorder();
    paintConnectedMaps(/** @type {any} */ (ctx), mr, [], new Map());
    expect(ctx.calls).toEqual({ images: [], names: [], outlines: 0 });
  });
});

describe('the picture a player gets', () => {
  const LAYERS = [{ id: 'l1', image_url: 'https://x.test/open.png', visible: true }, { id: 'l2', image_url: 'https://x.test/secret.png', visible: true, gm_only: true }];
  function pictureFor(isGM, fog) {
    mapsSignal.value = new Map([['a', map('Keep')], ['b', { ...map('Woods'), layers: LAYERS }]]);
    if (fog) fogSignal.value = new Map([['b', fog]]);
    changePin('out', { shows_map: true });
    open({ isGM });
    const [copy] = copiesOnShow(mr);
    const rects = [];
    const fills = [];
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      const ctx = real.apply(this, args);
      ctx.rect = (...r) => rects.push(r);
      ctx.fill = (rule) => fills.push(rule);
      return ctx;
    };
    try { paintCopyPicture(mr, copy, null, () => {}); } finally { HTMLCanvasElement.prototype.getContext = real; }
    return { rects, fills, sig: copySignature(mr, copy, null) };
  }

  it('lies under its own fog, open only where it was revealed', () => {
    // 10 squares at 48 px each.
    expect(pictureFor(false, { mode: 'hidden', revealed: ['2,3'] })).toMatchObject({ rects: [[0, 0, 480, 480], [96, 144, 48, 48]], fills: ['evenodd'] });
  });

  it('is all fog while that map has none on record, and has none where fog is off', () => {
    expect(pictureFor(false, null).rects).toEqual([[0, 0, 480, 480]]);
    mr.destroy();
    expect(pictureFor(false, { mode: 'visible', revealed: [] }).fills).toEqual([]);
  });

  it('has no fog for a GM', () => {
    expect(pictureFor(true, { mode: 'hidden', revealed: [] }).fills).toEqual([]);
  });

  it('leaves out the layers that only a GM sees', () => {
    expect(pictureFor(true, null).sig).toContain('secret.png');
    mr.destroy();
    const { sig } = pictureFor(false, null);
    expect(sig).toContain('open.png');
    expect(sig).not.toContain('secret.png');
  });
});

describe('the trail between two pins', () => {
  function strokes() {
    const calls = { lines: [], clips: 0 };
    const ctx = new Proxy({}, {
      get: (t, p) => {
        if (p === 'lineTo') return (x, y) => calls.lines.push([x, y]);
        if (p === 'clip') return () => { calls.clips++; };
        return t[p] ?? (() => {});
      },
      set: (t, p, v) => { t[p] = v; return true; },
    });
    paintLinkTrails(/** @type {any} */ (ctx), mr);
    return calls;
  }

  it('is off until either pin turns it on', () => {
    open();
    expect(strokes().lines).toEqual([]);
    changePin('back', { shows_trail: true });
    // To the middle of square 0, 5 of the copy, which starts at square 11.
    expect(strokes()).toEqual({ lines: [[11.5 * 50, 5.5 * 50]], clips: 0 });
  });

  it('shows to a player who sees the other map, and stops at its fog', () => {
    changePin('out', { shows_trail: true });
    open({ isGM: false });
    expect(strokes().lines).toEqual([]);
    changePin('out', { shows_map: true });
    expect(strokes()).toMatchObject({ lines: [[575, 275]], clips: 1 });
  });

  it('is ink on both sheets, and leaves the wood between them bare', () => {
    const at = [];
    const ctx = new Proxy({}, { get: (t, p) => (p === 'moveTo' ? (x) => at.push(x) : t[p] ?? (() => {})), set: (t, p, v) => { t[p] = v; return true; } });
    drawInkTrail(ctx, { x: 7.5, y: 5 }, { x: 14, y: 5 }, { w: 10, h: 10 }, { side: 'right', x: 11.5, y: 0, w: 10, h: 10 }, 1);
    expect(at.some((x) => x < 10)).toBe(true);
    expect(at.some((x) => x > 11.5)).toBe(true);
    expect(at.filter((x) => x > 10.1 && x < 11.4)).toEqual([]);
  });
});
