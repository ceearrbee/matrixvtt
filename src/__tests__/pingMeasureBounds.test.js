import { describe, it, expect, vi, beforeAll } from 'vitest';
import Konva from 'konva';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { createPingsLayer, MAX_ACTIVE_PINGS } from '../map/layers/pings.js';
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
});
