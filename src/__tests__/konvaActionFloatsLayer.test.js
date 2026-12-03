/**
 * Konva action-floats layer: a fixed pool of Text nodes that is reused for
 * every float, hidden after 1.2 s, and drift-free under reduced motion.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import {
  createActionFloatsLayer, floatFrame,
  FLOAT_POOL_SIZE, FLOAT_LIFETIME_MS, FLOAT_DRIFT_PX,
} from '../map/layers/action-floats.js';
import { HP_COLORS, MAP_COLORS } from '../utils/ui-constants.js';

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2dCtx = () => {
    const base = {
      canvas: null, fillStyle: '', strokeStyle: '',
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: () => ({ width: 0 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createPattern: () => ({}),
    };
    return new Proxy(base, {
      get(target, prop) { return prop in target ? target[prop] : () => undefined; },
      set(target, prop, value) { target[prop] = value; return true; },
    });
  };
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind) {
    if (kind === '2d') { const ctx = make2dCtx(); ctx.canvas = this; return ctx; }
    return orig ? orig.call(this, kind) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

function makeStage() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  return new Konva.Stage({ container, width: 400, height: 300 });
}

let stage;
let api;

beforeEach(() => {
  vi.useFakeTimers();
  stage = makeStage();
  api = createActionFloatsLayer(stage, { zoom: 1 });
});

afterEach(() => {
  api.destroy();
  stage.destroy();
  stage.container()?.remove();
  document.documentElement.classList.remove('reduced-motion');
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const texts = () => api.layer.find('Text');
const visibleTexts = () => texts().filter((t) => t.visible());

describe('floatFrame', () => {
  it('starts in place at full opacity', () => {
    expect(floatFrame(0)).toEqual({ rise: 0, opacity: 1 });
  });

  it('ends fully drifted and transparent at the lifetime', () => {
    const end = floatFrame(FLOAT_LIFETIME_MS);
    expect(end.rise).toBe(FLOAT_DRIFT_PX);
    expect(end.opacity).toBe(0);
  });

  it('only rises and fades as time passes, and clamps outside the lifetime', () => {
    let prev = floatFrame(0);
    for (let ms = 100; ms <= FLOAT_LIFETIME_MS; ms += 100) {
      const next = floatFrame(ms);
      expect(next.rise).toBeGreaterThanOrEqual(prev.rise);
      expect(next.opacity).toBeLessThanOrEqual(prev.opacity);
      prev = next;
    }
    expect(floatFrame(-50)).toEqual(floatFrame(0));
    expect(floatFrame(FLOAT_LIFETIME_MS * 5)).toEqual(floatFrame(FLOAT_LIFETIME_MS));
  });
});

describe('createActionFloatsLayer pool', () => {
  it('lasts 1.2 s', () => {
    expect(FLOAT_LIFETIME_MS).toBe(1200);
  });

  it('creates the whole pool up front, hidden', () => {
    expect(texts()).toHaveLength(FLOAT_POOL_SIZE);
    expect(visibleTexts()).toHaveLength(0);
  });

  it('shows the text in the colour from HP_COLORS at the given point', () => {
    api.addFloat(120, 80, '-8', 'DANGER');
    const [node] = visibleTexts();
    expect(node.text()).toBe('-8');
    expect(node.fill().toLowerCase()).toBe(HP_COLORS.DANGER.toLowerCase());
    expect(node.x()).toBe(120);
    expect(node.y()).toBe(80);
  });

  it('never creates a node after construction, however many floats fire', () => {
    const before = new Set(texts());
    const created = vi.spyOn(Konva, 'Text');
    for (let i = 0; i < FLOAT_POOL_SIZE * 3; i += 1) api.addFloat(10, 10, `-${i + 1}`, 'DANGER');
    expect(created).not.toHaveBeenCalled();
    expect(texts()).toHaveLength(FLOAT_POOL_SIZE);
    expect(new Set(texts())).toEqual(before);
  });

  it('reuses a busy node for the newest float once the pool is full', () => {
    for (let i = 0; i < FLOAT_POOL_SIZE; i += 1) api.addFloat(10, 10, `-${i + 1}`, 'DANGER');
    api.addFloat(10, 10, 'miss', 'NEUTRAL');
    expect(visibleTexts()).toHaveLength(FLOAT_POOL_SIZE);
    expect(visibleTexts().map((t) => t.text())).toContain('miss');
    expect(visibleTexts().map((t) => t.text())).not.toContain('-1');
  });

  it('does not let a recycled node expire on its old timer', () => {
    api.addFloat(10, 10, '-1', 'DANGER');
    vi.advanceTimersByTime(600);
    for (let i = 1; i <= FLOAT_POOL_SIZE; i += 1) api.addFloat(10, 10, `-${i + 1}`, 'DANGER');
    vi.advanceTimersByTime(650);
    expect(visibleTexts()).toHaveLength(FLOAT_POOL_SIZE);
  });

  it('ignores a float with a non-finite position or empty text', () => {
    api.addFloat(NaN, 10, '-8', 'DANGER');
    api.addFloat(10, Infinity, '-8', 'DANGER');
    api.addFloat(10, 10, '', 'DANGER');
    expect(visibleTexts()).toHaveLength(0);
  });

  it('falls back to the map ink for an unknown key', () => {
    api.addFloat(10, 10, 'x', 'PURPLE');
    expect(visibleTexts()[0].fill().toLowerCase()).toBe(MAP_COLORS.INK.toLowerCase());
  });

  it('draws a neutral float in the theme inverse text colour', () => {
    api.destroy();
    api = createActionFloatsLayer(stage, { zoom: 1, _colors: { textInverse: 'rgb(1, 2, 3)' } });
    api.addFloat(10, 10, 'miss', 'NEUTRAL');
    expect(visibleTexts()[0].fill()).toBe('rgb(1, 2, 3)');
  });

  it('keeps no status-colour entry of its own for the neutral float', () => {
    expect(HP_COLORS).not.toHaveProperty('NEUTRAL');
  });

  it('hides the node after the lifetime and not before', () => {
    api.addFloat(10, 10, '-8', 'DANGER');
    vi.advanceTimersByTime(FLOAT_LIFETIME_MS - 1);
    expect(visibleTexts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(visibleTexts()).toHaveLength(0);
  });

  it('stops its timers on destroy', () => {
    api.addFloat(10, 10, '-8', 'DANGER');
    api.destroy();
    expect(() => vi.advanceTimersByTime(FLOAT_LIFETIME_MS * 2)).not.toThrow();
  });
});

describe('createActionFloatsLayer motion', () => {
  it('drifts with one shared animation and no tween per float', () => {
    const tween = vi.spyOn(Konva, 'Tween');
    const start = vi.spyOn(Konva.Animation.prototype, 'start');
    api.addFloat(10, 10, '-8', 'DANGER');
    api.addFloat(30, 10, '+5', 'GOOD');
    expect(tween).not.toHaveBeenCalled();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('shows in place with no animation under reduced motion, and still hides', () => {
    document.documentElement.classList.add('reduced-motion');
    const tween = vi.spyOn(Konva, 'Tween');
    const start = vi.spyOn(Konva.Animation.prototype, 'start');
    api.addFloat(10, 90, '-8', 'DANGER');

    expect(start).not.toHaveBeenCalled();
    expect(tween).not.toHaveBeenCalled();
    const [node] = visibleTexts();
    expect(node.y()).toBe(90);
    expect(node.opacity()).toBe(1);

    vi.advanceTimersByTime(FLOAT_LIFETIME_MS - 1);
    expect(visibleTexts()).toHaveLength(1);
    expect(node.y()).toBe(90);
    vi.advanceTimersByTime(1);
    expect(visibleTexts()).toHaveLength(0);
  });
});
