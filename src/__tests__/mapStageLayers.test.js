/**
 * The map stage builds its layers once per renderer and never adds more.
 * They stay separate so a drag frame repaints only three of them, so Konva's
 * advice of 3 to 5 layers is not followed and its warning is not wanted.
 */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import Konva from 'konva';
import { MapRenderer } from '../map-renderer.js';
import { activeMapIdSignal } from '../state/signals.js';

let origGetContext;
beforeAll(() => {
  origGetContext = HTMLCanvasElement.prototype.getContext;
  const make2d = () => new Proxy({
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}),
  }, {
    get(t, p) { return p in t ? t[p] : () => undefined; },
    set(t, p, v) { t[p] = v; return true; },
  });
  HTMLCanvasElement.prototype.getContext = function () { const c = make2d(); c.canvas = this; return c; };
});
afterAll(() => { HTMLCanvasElement.prototype.getContext = origGetContext; });
afterEach(() => { vi.restoreAllMocks(); });

function makeRenderer() {
  const host = document.createElement('div');
  vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 600, left: 0, top: 0, right: 800, bottom: 600 });
  const state = {
    map: null, tokens: new Map(), fog: { mode: 'hidden', revealed: [] }, drawings: [],
    initiative: { active: false, order: [], current_index: 0, round: 0 },
    isGM: () => false, userId: '@t:s', subscribe: vi.fn(), sendStateEvent: vi.fn(),
  };
  return new MapRenderer(host, state);
}

describe('map stage layers', () => {
  it('builds without the layer-count warning and leaves Konva warnings on', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const renderer = makeRenderer();
    expect(warn.mock.calls.filter(([msg]) => /layers/.test(String(msg)))).toEqual([]);
    expect(Konva.showWarnings).toBe(true);
    renderer.destroy();
  });

  it('keeps the same layers through renders and a map switch', () => {
    const renderer = makeRenderer();
    const before = renderer.stage.getLayers().length;
    activeMapIdSignal.value = 'other-map';
    renderer.render();
    renderer.render();
    expect(renderer.stage.getLayers()).toHaveLength(before);
    renderer.destroy();
  });

  it('gives a layer a canvas only while it has something to draw', () => {
    const renderer = makeRenderer();
    const layer = renderer._pingsApi.layer;
    const sizeOf = () => [layer.canvas._canvas.width > 0, layer.canvas._canvas.height > 0];
    layer.draw();
    expect(sizeOf()).toEqual([false, false]);

    const dot = new Konva.Circle({ radius: 5 });
    const group = new Konva.Group();
    layer.add(group.add(dot));
    layer.draw();
    expect(sizeOf()).toEqual([true, true]);

    dot.visible(false);
    layer.draw();
    expect(sizeOf()).toEqual([false, false]);

    dot.visible(true);
    renderer.stage.width(900);
    layer.draw();
    expect(layer.canvas._canvas.width).toBe(900 * layer.canvas.getPixelRatio());
    renderer.destroy();
  });
});
