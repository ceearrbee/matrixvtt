import { describe, it, expect, vi, beforeAll } from 'vitest';
import Konva from 'konva';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { createPingsLayer, MAX_ACTIVE_PINGS } from '../map/layers/pings.js';
import { paintDragGhost, paintMeasureLine } from '../map/layers/overlays.js';
import { showRemoteMeasure, clearRemoteMeasures } from '../map/shared-measure.js';
import { EVENT_TYPES } from '../utils/constants.js';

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

describe('Ping and Measure Bounds and Lifecycle', () => {
  it('_handlePing drops non-finite and out-of-range coordinates', async () => {
    const mr = { addPing: vi.fn() };
    const chat = {
      clientManager: { userId: '@me:hs' },
      state: {
        map: { width_cells: 10, height_cells: 10, cell_px: 50 },
        mapRenderer: mr,
      },
    };

    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.PING,
      sender: '@other:hs',
      content: { x_frac: NaN, y_frac: 5000, color: '#ff0000' },
    });
    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.PING,
      sender: '@other:hs',
      content: { x_frac: 5000, y_frac: Infinity, color: '#ff0000' },
    });
    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.PING,
      sender: '@other:hs',
      content: { x_frac: -1, y_frac: 5000, color: '#ff0000' },
    });
    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.PING,
      sender: '@other:hs',
      content: { x_frac: 5000, y_frac: 10001, color: '#ff0000' },
    });
    expect(mr.addPing).not.toHaveBeenCalled();

    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.PING,
      sender: '@other:hs',
      content: { x_frac: 5000, y_frac: 5000, color: 'javascript:alert(1)' },
    });
    expect(mr.addPing).toHaveBeenCalledWith(250, 250, undefined);
  });

  it('_handlePing shows a ping for the open map or from an old client, and drops one for another map', async () => {
    const mr = { addPing: vi.fn() };
    const chat = {
      clientManager: { userId: '@me:hs' },
      state: { map: { id: 'm1', width_cells: 10, height_cells: 10, cell_px: 50 }, mapRenderer: mr },
    };
    const ping = (extra) => handleTimelineEvent(chat, {
      type: EVENT_TYPES.PING, sender: '@other:hs', content: { x_frac: 5000, y_frac: 5000, ...extra },
    });
    await ping({ map_id: 'm2' });
    expect(mr.addPing).not.toHaveBeenCalled();
    await ping({ map_id: 'm1' });
    await ping({});
    expect(mr.addPing).toHaveBeenCalledTimes(2);
  });

  it('createPingsLayer drops NaN coordinates and enforces MAX_ACTIVE_PINGS cap', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const stage = new Konva.Stage({ container, width: 400, height: 300 });
    const layerApi = createPingsLayer(stage, { zoom: 1 });

    layerApi.addPing(NaN, 50);
    layerApi.addPing(50, Infinity);
    expect(layerApi.layer.find('Circle').length).toBe(0);

    for (let i = 0; i < MAX_ACTIVE_PINGS + 5; i++) {
      layerApi.addPing(i * 10, 50, '#00ff00');
    }
    expect(layerApi.layer.find('Circle').length).toBeLessThanOrEqual(MAX_ACTIVE_PINGS);

    layerApi.destroy();
    stage.destroy();
    container.remove();
  });

  it('showRemoteMeasure rejects out-of-range coordinates and clearRemoteMeasures cleans up', () => {
    const mr = {
      state: { map: { id: 'm1', width_cells: 10, height_cells: 10, cell_px: 40 } },
      _remoteMeasures: new Map(),
      render: vi.fn(),
    };

    showRemoteMeasure(mr, '@other:hs', { map_id: 'm1', x1_frac: -10, y1_frac: 0, x2_frac: 5000, y2_frac: 5000 });
    expect(mr._remoteMeasures.size).toBe(0);

    showRemoteMeasure(mr, '@other:hs', { map_id: 'm1', x1_frac: 0, y1_frac: 0, x2_frac: 5000, y2_frac: 5000 });
    expect(mr._remoteMeasures.size).toBe(1);
    expect(mr._remoteMeasureTimers?.size).toBe(1);

    clearRemoteMeasures(mr);
    expect(mr._remoteMeasures.size).toBe(0);
    expect(mr._remoteMeasureTimers?.size).toBe(0);
  });

  it('paintMeasureLine uses theme ruler colors and draws a readout pill', () => {
    const fills = [];
    const strokes = [];
    const texts = [];
    const ctx = {
      save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
      setLineDash: vi.fn(), stroke: vi.fn(() => strokes.push(ctx.strokeStyle)),
      fill: vi.fn(() => fills.push(ctx.fillStyle)), rect: vi.fn(), roundRect: vi.fn(),
      measureText: () => ({ width: 32 }),
      fillText: vi.fn((text) => texts.push({ text, fill: ctx.fillStyle, font: ctx.font })),
      fillStyle: '', strokeStyle: '', lineWidth: 0, font: '', textAlign: '', textBaseline: '',
    };
    const mr = {
      zoom: 1,
      _colors: { rulerBg: '#f3f4f3', rulerBorder: '#333', rulerText: '#111', labelFont: 'Work Sans' },
      state: { map: { cell_px: 40, cell_feet: 5 }, settings: {} },
    };
    paintMeasureLine(ctx, mr, { x: 0, y: 0 }, { x: 80, y: 0 });
    expect(fills).toContain('#f3f4f3');
    expect(strokes).toContain('#333');
    expect(texts[0]).toMatchObject({ text: '10 ft', fill: '#111' });
    expect(texts[0].font).toContain('Work Sans');
    paintMeasureLine(ctx, { ...mr, zoom: 3 }, { x: 0, y: 0 }, { x: 80, y: 0 });
    expect(texts[1].font).toContain('600 4px');
  });

  it('paintMeasureLine keeps the plain label when the look sets no ruler', () => {
    const ctx = {
      save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
      setLineDash: vi.fn(), stroke: vi.fn(), fill: vi.fn(), fillText: vi.fn(),
    };
    const mr = { zoom: 1, _colors: {}, state: { map: { cell_px: 40, cell_feet: 5 }, settings: {} } };
    paintMeasureLine(ctx, mr, { x: 0, y: 0 }, { x: 80, y: 0 });
    expect(ctx.fill).not.toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalledTimes(1);
    expect(ctx.fillText).toHaveBeenCalledWith('10 ft', 40, -5);
  });

  it('paintDragGhost draws origin ghost and destination ring during drag', () => {
    const arcs = [];
    const ctx = {
      save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
      setLineDash: vi.fn(), stroke: vi.fn(),
      arc: vi.fn((x, y, r) => arcs.push({ x, y, r })),
      strokeStyle: '', globalAlpha: 1, lineWidth: 0,
    };
    const mr = {
      zoom: 1,
      draggedToken: 't1',
      _dragOrigin: { col: 1, row: 1, carried: ['t2'] },
      _dragPreview: new Map([['t1', { col: 3, row: 1 }], ['t2', { col: 3, row: 2 }]]),
      _colors: { selected: '#0a3a70', tokenRim: 'white' },
      state: {
        map: { cell_px: 40, width_cells: 10, height_cells: 10 },
        tokens: new Map([['t1', { id: 't1', col: 1, row: 1, size: 1 }], ['t2', { id: 't2', col: 1, row: 2, size: 1 }]]),
        settings: {},
      },
    };
    paintDragGhost(ctx, mr);
    expect(arcs.map(({ x, y }) => [x, y])).toEqual([[60, 60], [140, 60], [60, 100], [140, 100]]);
    arcs.length = 0;
    paintDragGhost(ctx, { ...mr, _colors: { selected: '#0a3a70' } });
    expect(arcs).toEqual([]);
  });
});
