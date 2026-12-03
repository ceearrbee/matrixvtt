/**
 * The fog brush paints reveal or hide cell by cell. A stroke gathers
 * cells while the pointer moves and writes once, when it ends.
 */
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import Konva from 'konva';
import { cellsUnderBrush } from '../map/fog-brush.js';
import { beginFogBrush, extendFogBrush, commitFogBrush, cancelFogBrush } from '../map/actions/fog-brush.js';
import { paintFogBrush } from '../map/layers/overlays.js';
import { setupTools } from '../map/input/tools.js';
import { MapRenderer } from '../map-renderer.js';
import { fogBrushSizeSignal } from '../state/ui-signals.js';
import { FOG_BRUSH_TOOLS } from '../utils/ui-constants.js';

const MAP = { width_cells: 6, height_cells: 4, cell_px: 40 };
const at = (col, row) => ({ x: col * 40 + 20, y: row * 40 + 20 });

describe('cellsUnderBrush', () => {
  it('is the one cell under the pointer at size 1', () => {
    expect(cellsUnderBrush(at(2, 1), 1, MAP)).toEqual(['2,1']);
  });

  it('is a plus of five cells at size 2 when centred on a cell', () => {
    expect(cellsUnderBrush(at(2, 1), 2, MAP).sort()).toEqual(['1,1', '2,0', '2,1', '2,2', '3,1']);
  });

  it('is the full 3 by 3 block at size 3', () => {
    expect(cellsUnderBrush(at(2, 1), 3, MAP)).toHaveLength(9);
  });

  it('stays inside the map at a corner', () => {
    expect(cellsUnderBrush(at(0, 0), 3, MAP).sort()).toEqual(['0,0', '0,1', '1,0', '1,1']);
  });

  it('gives nothing for a point far outside the map', () => {
    expect(cellsUnderBrush({ x: -500, y: -500 }, 3, MAP)).toEqual([]);
  });
});

function makeMr({ isGM = true, revealed = ['0,0', '1,0'] } = {}) {
  return {
    activeTool: FOG_BRUSH_TOOLS.REVEAL,
    _fogBrush: null,
    render: vi.fn(),
    state: {
      isGM: () => isGM, map: MAP,
      fog: { mode: 'hidden', revealed },
      updateFog: vi.fn().mockResolvedValue(undefined),
    },
  };
}

describe('a brush stroke', () => {
  it('gathers cells while moving and writes nothing until it ends', () => {
    fogBrushSizeSignal.value = 1;
    const mr = makeMr();
    beginFogBrush(mr, at(3, 1).x, at(3, 1).y);
    extendFogBrush(mr, at(4, 1).x, at(4, 1).y);
    extendFogBrush(mr, at(4, 1).x + 3, at(4, 1).y);
    expect([...mr._fogBrush.cells].sort()).toEqual(['3,1', '4,1']);
    expect(mr.state.updateFog).not.toHaveBeenCalled();
  });

  it('keeps the squares as plain numbers for painting, each once, and no pointer position', () => {
    fogBrushSizeSignal.value = 1;
    const mr = makeMr();
    beginFogBrush(mr, at(3, 1).x, at(3, 1).y);
    extendFogBrush(mr, at(4, 1).x, at(4, 1).y);
    extendFogBrush(mr, at(4, 1).x + 3, at(4, 1).y);
    expect(mr._fogBrush.squares).toEqual([3, 1, 4, 1]);
    expect(mr._fogBrush).not.toHaveProperty('at');
  });

  it('reveals the whole stroke in one write, keeping what was already revealed', async () => {
    fogBrushSizeSignal.value = 1;
    const mr = makeMr();
    beginFogBrush(mr, at(3, 1).x, at(3, 1).y);
    extendFogBrush(mr, at(4, 1).x, at(4, 1).y);
    await commitFogBrush(mr);
    expect(mr.state.updateFog).toHaveBeenCalledTimes(1);
    const sent = mr.state.updateFog.mock.calls[0][0];
    expect(sent.revealed.sort()).toEqual(['0,0', '1,0', '3,1', '4,1']);
    expect(mr._fogBrush).toBeNull();
  });

  it('hides the cells it passes over', async () => {
    fogBrushSizeSignal.value = 1;
    const mr = makeMr();
    mr.activeTool = FOG_BRUSH_TOOLS.HIDE;
    beginFogBrush(mr, at(0, 0).x, at(0, 0).y);
    await commitFogBrush(mr);
    expect(mr.state.updateFog.mock.calls[0][0].revealed).toEqual(['1,0']);
  });

  it('uses the chosen brush size', () => {
    fogBrushSizeSignal.value = 3;
    const mr = makeMr();
    beginFogBrush(mr, at(2, 1).x, at(2, 1).y);
    expect(mr._fogBrush.cells.size).toBe(9);
  });

  it('writes nothing for a stroke that touched no cell', async () => {
    const mr = makeMr();
    beginFogBrush(mr, -500, -500);
    await commitFogBrush(mr);
    expect(mr.state.updateFog).not.toHaveBeenCalled();
  });

  it('is for the GM only', () => {
    const mr = makeMr({ isGM: false });
    beginFogBrush(mr, at(1, 1).x, at(1, 1).y);
    expect(mr._fogBrush).toBeNull();
  });

  it('drops the stroke on cancel without writing', async () => {
    const mr = makeMr();
    beginFogBrush(mr, at(1, 1).x, at(1, 1).y);
    cancelFogBrush(mr);
    await commitFogBrush(mr);
    expect(mr.state.updateFog).not.toHaveBeenCalled();
  });
});

describe('painting a stroke', () => {
  function recorder() {
    const calls = [];
    const note = (name) => (...args) => calls.push([name, ...args]);
    return {
      calls,
      beginPath: note('beginPath'), rect: note('rect'), fill: note('fill'), stroke: note('stroke'),
      fillRect: note('fillRect'), strokeRect: note('strokeRect'),
      set fillStyle(v) { calls.push(['fillStyle', v]); }, set strokeStyle(v) { calls.push(['strokeStyle', v]); },
      set lineWidth(v) { calls.push(['lineWidth', v]); },
    };
  }

  it('draws every square in one path with one fill and one stroke', () => {
    fogBrushSizeSignal.value = 3;
    const mr = makeMr();
    beginFogBrush(mr, at(2, 1).x, at(2, 1).y);
    const ctx = recorder();
    paintFogBrush(ctx, mr);
    const count = (name) => ctx.calls.filter(([n]) => n === name).length;
    expect(count('beginPath')).toBe(1);
    expect(count('rect')).toBe(9);
    expect(count('fill')).toBe(1);
    expect(count('stroke')).toBe(1);
    expect(count('fillRect') + count('strokeRect')).toBe(0);
  });

  it('draws nothing without a stroke', () => {
    const ctx = recorder();
    paintFogBrush(ctx, makeMr());
    expect(ctx.calls).toEqual([]);
  });
});

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2d = () => new Proxy({
    canvas: null, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
  }, { get(t, p) { return p in t ? t[p] : () => undefined; }, set(t, p, v) { t[p] = v; return true; } });
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k) {
    if (k === '2d') { const c = make2d(); c.canvas = this; return c; }
    return orig ? orig.call(this, k) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

describe('the brush on the map', () => {
  let stage, container, dispose;
  afterEach(() => { dispose?.(); stage?.destroy(); container?.remove(); });

  const fire = (type, x, y, button = 0) =>
    stage._fire(type, { evt: { button, clientX: x, clientY: y }, target: stage });

  it('paints one write per drag, however many pointer moves it takes', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    stage = new Konva.Stage({ container, width: 400, height: 300 });
    fogBrushSizeSignal.value = 1;
    const mr = {
      ...makeMr(), stage, zoom: 1, panX: 0, panY: 0, _spaceDown: false, isDragging: false,
      _pingMode: false, _facingModeTokenId: null,
      areaSelectionMode: null, areaSelectionStart: null, areaSelectionCurrent: null,
      requestRender: vi.fn(), requestPanFrame: vi.fn(),
    };
    mr.state = { ...mr.state, tokens: new Map(), canDraw: () => true };
    dispose = setupTools(mr);
    fire('mousedown', 20, 20);
    for (let x = 30; x <= 200; x += 10) fire('mousemove', x, 20);
    expect(mr.state.updateFog).not.toHaveBeenCalled();
    await fire('mouseup', 200, 20);
    expect(mr.state.updateFog).toHaveBeenCalledTimes(1);
    expect(mr.state.updateFog.mock.calls[0][0].revealed).toContain('4,0');
  });

  describe('a stroke that does not end cleanly', () => {
    function startStroke() {
      container = document.createElement('div');
      document.body.appendChild(container);
      stage = new Konva.Stage({ container, width: 400, height: 300 });
      fogBrushSizeSignal.value = 1;
      const mr = {
        ...makeMr(), stage, zoom: 1, panX: 0, panY: 0, _spaceDown: false, isDragging: false,
        _pingMode: false, _facingModeTokenId: null,
        areaSelectionMode: null, areaSelectionStart: null, areaSelectionCurrent: null,
        requestRender: vi.fn(), requestPanFrame: vi.fn(),
      };
      mr.state = { ...mr.state, tokens: new Map(), canDraw: () => true };
      dispose = setupTools(mr);
      fire('mousedown', 20, 20);
      fire('mousemove', 60, 20);
      return mr;
    }

    it('finishes by the stroke, not by whichever tool is active when the button comes up', async () => {
      const mr = startStroke();
      mr.activeTool = 'pointer';
      await fire('mouseup', 60, 20);
      expect(mr.state.updateFog).toHaveBeenCalledTimes(1);
      expect(mr.state.updateFog.mock.calls[0][0].revealed).toEqual(expect.arrayContaining(['0,0', '1,0']));
    });

    it('drops the stroke without a write when the tool changes mid-drag', () => {
      const mr = startStroke();
      mr.render = vi.fn();
      MapRenderer.prototype.setTool.call(mr, 'pencil');
      expect(mr._fogBrush).toBeNull();
      expect(mr.state.updateFog).not.toHaveBeenCalled();
    });

    it('drops the stroke when the button is released outside the stage', async () => {
      const mr = startStroke();
      document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      expect(mr._fogBrush).toBeNull();
      await fire('mouseup', 60, 20);
      expect(mr.state.updateFog).not.toHaveBeenCalled();
    });

    it('keeps the stroke when the button is released over the stage', async () => {
      const mr = startStroke();
      stage.container().dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      expect(mr._fogBrush).not.toBeNull();
      await fire('mouseup', 60, 20);
      expect(mr.state.updateFog).toHaveBeenCalledTimes(1);
    });

    it('drops the stroke when the window loses focus', () => {
      const mr = startStroke();
      window.dispatchEvent(new Event('blur'));
      expect(mr._fogBrush).toBeNull();
      expect(mr.state.updateFog).not.toHaveBeenCalled();
    });

    it('drops the stroke when a move arrives with no button held', async () => {
      const mr = startStroke();
      stage._fire('mousemove', { evt: { clientX: 120, clientY: 20, buttons: 0 }, target: stage });
      expect(mr._fogBrush).toBeNull();
      await fire('mouseup', 120, 20);
      expect(mr.state.updateFog).not.toHaveBeenCalled();
    });

    it('stops listening to the window once the tools are torn down', () => {
      const mr = startStroke();
      dispose(); dispose = null;
      mr._fogBrush = { reveal: true, cells: new Set(['0,0']) };
      window.dispatchEvent(new Event('blur'));
      expect(mr._fogBrush).not.toBeNull();
    });
  });
});
