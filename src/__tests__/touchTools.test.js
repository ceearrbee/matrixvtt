import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import Konva from 'konva';
import { setupTools, strokeIsActive } from '../map/input/tools.js';
import { setupPanZoom } from '../map/input/pan-zoom.js';
import { pendingPlacementSignal } from '../state/signals.js';
import { oneShotMapModeSignal } from '../state/ui-signals.js';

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

function touch(x, y) { return { clientX: x, clientY: y }; }

function makeRig() {
  const container = document.createElement('div');
  container.getBoundingClientRect = () => ({
    left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300,
  });
  document.body.appendChild(container);
  const stage = new Konva.Stage({ container, width: 400, height: 300 });
  const mr = {
    stage,
    zoom: 1, panX: 0, panY: 0,
    activeTool: 'pointer',
    drawColor: '#fff', drawWidth: 2,
    selectedToken: null,
    state: {
      tokens: new Map(),
      drawings: [],
      walls: new Map(),
      templates: new Map(),
      pins: new Map(),
      map: { id: 'm1', cell_px: 40, width_cells: 10, height_cells: 10 },
      isGM: () => true,
      canDraw: () => true,
      canMoveToken: () => true,
      addDrawing: vi.fn().mockResolvedValue(),
      removeDrawing: vi.fn().mockResolvedValue(),
      addWall: vi.fn().mockResolvedValue(),
      addTemplate: vi.fn().mockResolvedValue(),
      updateToken: vi.fn().mockResolvedValue(),
    },
    render: vi.fn(),
    requestRender: vi.fn(),
    requestPanFrame: vi.fn(),
    setSelectedToken: vi.fn(),
    _exitFacingMode: vi.fn(),
    broadcastPing: vi.fn(),
    showAddTokenDialog: vi.fn(),
    showTokenContextMenu: vi.fn(),
    showMapContextMenu: vi.fn(),
    completeAreaSelection: vi.fn().mockResolvedValue(),
  };
  return { stage, mr, container };
}

describe('touch tool input', () => {
  let stage, mr, container, disposeTools, disposePan;

  beforeEach(() => {
    pendingPlacementSignal.value = null;
    ({ stage, mr, container } = makeRig());
    disposeTools = setupTools(mr);
    disposePan = setupPanZoom(mr);
  });

  afterEach(() => {
    vi.useRealTimers();
    pendingPlacementSignal.value = null;
    disposeTools?.();
    disposePan?.();
    stage.destroy();
    container.remove();
  });

  it('commits a pencil stroke on single-finger touch without panning', async () => {
    mr.activeTool = 'pencil';
    stage._fire('touchstart', { evt: { touches: [touch(10, 10)] } });
    stage._fire('touchmove', { evt: { touches: [touch(50, 60)] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(50, 60)] } });
    await Promise.resolve();
    await Promise.resolve();
    expect(mr.state.addDrawing).toHaveBeenCalledTimes(1);
    expect(mr.state.addDrawing.mock.calls[0][0].type).toBe('pencil');
    expect(mr.panX).toBe(0);
    expect(mr.panY).toBe(0);
  });

  it('draws a rectangle with two taps, and stops the mouse events a browser adds after a tap', async () => {
    mr.activeTool = 'rect';
    const preventDefault = vi.fn();
    const tap = async (x, y) => {
      stage._fire('touchstart', { evt: { touches: [touch(x, y)] } });
      stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(x, y)], cancelable: true, preventDefault } });
      await Promise.resolve();
      await Promise.resolve();
    };
    await tap(20, 20);
    expect(mr.state.addDrawing).not.toHaveBeenCalled();
    expect(preventDefault).toHaveBeenCalled();
    await tap(100, 80);
    expect(mr.state.addDrawing).toHaveBeenCalledTimes(1);
    expect(mr.state.addDrawing.mock.calls[0][0]).toMatchObject({ type: 'rect', x: 20, y: 20, w: 80, h: 60 });
    expect(oneShotMapModeSignal.value).toBeNull();
  });

  it('updates and finishes area selection marquee on touch', async () => {
    mr.areaSelectionMode = 'reveal';
    stage._fire('touchstart', { evt: { touches: [touch(20, 20)] } });
    expect(mr.areaSelectionStart).toEqual({ x: 20, y: 20 });
    stage._fire('touchmove', { evt: { touches: [touch(100, 120)] } });
    expect(mr.areaSelectionCurrent).toEqual({ x: 100, y: 120 });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(100, 120)] } });
    await Promise.resolve();
    expect(mr.completeAreaSelection).toHaveBeenCalledTimes(1);
    expect(mr.panX).toBe(0);
  });

  it('handles one-shot placement, ping, and facing taps on touch', async () => {
    pendingPlacementSignal.value = { kind: 'new-token' };
    stage._fire('touchstart', { evt: { touches: [touch(80, 80)] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(80, 80)] } });
    await Promise.resolve();
    expect(mr.showAddTokenDialog).toHaveBeenCalledWith(2, 2);
    expect(pendingPlacementSignal.value).toBeNull();

    mr._pingMode = true;
    stage._fire('touchstart', { evt: { touches: [touch(90, 100)] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(90, 100)] } });
    await Promise.resolve();
    expect(mr.broadcastPing).toHaveBeenCalledWith(90, 100);
    expect(mr._pingMode).toBe(false);

    mr.state.tokens.set('t1', { id: 't1', col: 1, row: 1, size: 1 });
    mr._facingModeTokenId = 't1';
    stage._fire('touchstart', { evt: { touches: [touch(120, 60)] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(120, 60)] } });
    await Promise.resolve();
    expect(mr.state.updateToken).toHaveBeenCalledTimes(1);
    expect(mr._exitFacingMode).toHaveBeenCalledTimes(1);
  });

  it('stops the click a browser adds after a placing tap, which would press what appears under the finger', () => {
    const preventDefault = vi.fn();
    pendingPlacementSignal.value = { kind: 'new-token' };
    stage._fire('touchstart', { evt: { touches: [touch(45, 45)] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(45, 45)], cancelable: true, preventDefault } });
    expect(preventDefault).toHaveBeenCalled();
  });

  it('selects token on single-finger tap in pointer mode, but not after a pan drag', async () => {
    mr.state.tokens.set('t1', { id: 't1', col: 1, row: 1, size: 1 });
    stage._fire('touchstart', { evt: { touches: [touch(60, 60)] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(60, 60)] } });
    await Promise.resolve();
    expect(mr.setSelectedToken).toHaveBeenCalledWith('t1');

    mr.setSelectedToken.mockClear();
    stage._fire('touchstart', { evt: { touches: [touch(10, 10)] } });
    stage._fire('touchmove', { evt: { touches: [touch(40, 40)] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(40, 40)] } });
    await Promise.resolve();
    expect(mr.setSelectedToken).not.toHaveBeenCalled();
  });

  it('preserves long-press context menu without firing tap selection on release', async () => {
    vi.useFakeTimers();
    mr.state.tokens.set('t1', { id: 't1', col: 1, row: 1, size: 1 });
    stage._fire('touchstart', { evt: { touches: [touch(60, 60)] } });
    vi.advanceTimersByTime(550);
    expect(mr.showTokenContextMenu).toHaveBeenCalledTimes(1);
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(60, 60)] } });
    await Promise.resolve();
    expect(mr.setSelectedToken).not.toHaveBeenCalled();
  });

  it('cancels an active drawing stroke when a second finger touches down for pinch', async () => {
    mr.activeTool = 'pencil';
    stage._fire('touchstart', { evt: { touches: [touch(10, 10)] } });
    expect(strokeIsActive()).toBe(true);
    stage._fire('touchstart', { evt: { touches: [touch(10, 10), touch(100, 100)] } });
    expect(strokeIsActive()).toBe(false);
    stage._fire('touchend', { evt: { touches: [], changedTouches: [touch(100, 100)] } });
    await Promise.resolve();
    expect(mr.state.addDrawing).not.toHaveBeenCalled();
  });
});
