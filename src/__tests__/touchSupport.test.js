/**
 * Touch support. One-finger pan and
 * two-finger pinch zoom flow through `setupPanZoom` on the Konva
 * Stage; this test fires `touchstart`/`touchmove`/`touchend` Stage
 * events and checks the resulting `mr.panX/panY/zoom`.
 */

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { setupPanZoom } from '../map/input/pan-zoom.js';
import { pendingPlacementSignal } from '../state/signals.js';

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2d = () => new Proxy({
    canvas: null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}),
  }, {
    get(t, p) { return p in t ? t[p] : () => undefined; },
    set(t, p, v) { t[p] = v; return true; },
  });
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k) {
    if (k === '2d') { const c = make2d(); c.canvas = this; return c; }
    return orig ? orig.call(this, k) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

function makeRig() {
  const container = document.createElement('div');
  container.getBoundingClientRect = () => ({
    left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600,
  });
  document.body.appendChild(container);
  const stage = new Konva.Stage({ container, width: 800, height: 600 });
  const mr = {
    stage, zoom: 1, panX: 0, panY: 0,
    _isPanning: false, _spaceDown: false,
    render: vi.fn(),
    requestRender: vi.fn(),
    requestPanFrame: vi.fn(),
  };
  return { stage, mr, container };
}

function touch(x, y) { return { clientX: x, clientY: y }; }

describe('one-finger touch pan', () => {
  let rig, dispose;
  beforeEach(() => { rig = makeRig(); dispose = setupPanZoom(rig.mr); });
  afterEach(() => { dispose?.(); rig.stage.destroy(); rig.container.remove(); });

  it('translates pan by the delta between touchstart and touchmove', () => {
    rig.stage._fire('touchstart', { evt: { touches: [touch(80, 160)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(100, 200)] } });
    expect(rig.mr.panX).toBe(20);
    expect(rig.mr.panY).toBe(40);
  });

  it('stops panning after touchend', () => {
    rig.stage._fire('touchstart', { evt: { touches: [touch(80, 160)] } });
    rig.stage._fire('touchend', { evt: { touches: [] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(200, 300)] } });
    expect(rig.mr.panX).toBe(0);
    expect(rig.mr.panY).toBe(0);
  });

  it('does not pan on single-finger drag when a non-pointer tool is active', () => {
    rig.mr.activeTool = 'pencil';
    rig.stage._fire('touchstart', { evt: { touches: [touch(80, 160)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(140, 220)] } });
    expect(rig.mr.panX).toBe(0);
    expect(rig.mr.panY).toBe(0);
  });

  it('does not pan on single-finger drag when area selection or one-shot mode is active', () => {
    rig.mr.activeTool = 'pointer';
    rig.mr.areaSelectionMode = 'reveal';
    rig.stage._fire('touchstart', { evt: { touches: [touch(80, 160)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(140, 220)] } });
    expect(rig.mr.panX).toBe(0);
    expect(rig.mr.panY).toBe(0);

    rig.mr.areaSelectionMode = null;
    rig.mr._pingMode = true;
    rig.stage._fire('touchstart', { evt: { touches: [touch(80, 160)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(140, 220)] } });
    expect(rig.mr.panX).toBe(0);

    rig.mr._pingMode = false;
    pendingPlacementSignal.value = { kind: 'new-token' };
    rig.stage._fire('touchstart', { evt: { touches: [touch(80, 160)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(140, 220)] } });
    expect(rig.mr.panX).toBe(0);
    pendingPlacementSignal.value = null;
  });

  it('does not pan on single-finger drag when a token drag is in progress or starting on a movable token', () => {
    rig.mr.activeTool = 'pointer';
    rig.mr.state = {
      map: { cell_px: 40, width_cells: 10, height_cells: 10 },
      tokens: new Map([['t1', { id: 't1', col: 1, row: 1, size: 1 }]]),
      canMoveToken: () => true,
    };
    rig.stage._fire('touchstart', { evt: { touches: [touch(60, 60)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(120, 120)] } });
    expect(rig.mr.panX).toBe(0);
    expect(rig.mr.panY).toBe(0);

    rig.mr.state = null;
    rig.mr.isDragging = true;
    rig.stage._fire('touchstart', { evt: { touches: [touch(10, 10)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(50, 50)] } });
    expect(rig.mr.panX).toBe(0);
  });
});

describe('two-finger pinch zoom', () => {
  let rig, dispose;
  beforeEach(() => { rig = makeRig(); dispose = setupPanZoom(rig.mr); });
  afterEach(() => { dispose?.(); rig.stage.destroy(); rig.container.remove(); });

  it('doubling the touch distance doubles the zoom', () => {
    rig.stage._fire('touchstart', { evt: { touches: [touch(0, 0), touch(100, 0)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(0, 0), touch(200, 0)] } });
    expect(rig.mr.zoom).toBeCloseTo(2, 5);
  });

  it('allows two-finger pinch zoom and two-finger pan even when a drawing tool is active', () => {
    rig.mr.activeTool = 'pencil';
    rig.stage._fire('touchstart', { evt: { touches: [touch(50, 50), touch(150, 50)] } });
    rig.stage._fire('touchmove', { evt: { touches: [touch(70, 80), touch(170, 80)] } });
    expect(rig.mr.panX).toBe(20);
    expect(rig.mr.panY).toBe(30);
    expect(rig.mr.zoom).toBeCloseTo(1, 5);

    rig.stage._fire('touchmove', { evt: { touches: [touch(70, 80), touch(270, 80)] } });
    expect(rig.mr.zoom).toBeCloseTo(2, 5);
  });
});
