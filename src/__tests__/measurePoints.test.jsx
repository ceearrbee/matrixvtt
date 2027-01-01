/** Measuring round corners: Shift+click or Add point, the total, and what the others receive. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { setupTools, strokeCancel } from '../map/input/tools.js';
import { clearMeasure } from '../map/input/measure.js';
import { paintMeasureLine } from '../map/layers/overlays.js';
import { MAX_CORNERS, showRemoteMeasure } from '../map/shared-measure.js';
import { MeasureBanner } from '../ui/MeasureBanner.jsx';
import { activeMapToolSignal, measuredSignal, oneShotMapModeSignal } from '../state/ui-signals.js';

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({ canvas: this }, { get: (t, p) => (p in t ? t[p] : () => undefined), set: (t, p, v) => { t[p] = v; return true; } });
  };
});

const map = { id: 'm1', cell_px: 40, width_cells: 10, height_cells: 5 };
let stage;
let mr;
let dispose;

beforeEach(() => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  stage = new Konva.Stage({ container, width: 400, height: 200 });
  mr = {
    stage, zoom: 1, panX: 0, panY: 0, activeTool: 'measure', _remoteMeasures: new Map(),
    render: vi.fn(), requestRender: vi.fn(),
    state: { map, settings: {}, isGM: () => false, canDraw: () => true, sendRoomEvent: vi.fn().mockResolvedValue('e') },
  };
  activeMapToolSignal.value = 'measure';
  dispose = setupTools(mr);
});

afterEach(() => {
  cleanup();
  dispose();
  clearMeasure(mr);
  strokeCancel();
  oneShotMapModeSignal.value = null;
  activeMapToolSignal.value = 'pointer';
  stage.destroy();
});

const fire = (name, x, y, shiftKey) => stage._fire(name, { evt: { button: 0, buttons: 1, clientX: x, clientY: y, shiftKey }, target: stage });
const click = (x, y, shiftKey = false) => { fire('mousedown', x, y, shiftKey); fire('mouseup', x, y, shiftKey); };
const lastSent = () => mr.state.sendRoomEvent.mock.calls.at(-1)[1];
const line = () => [mr._measureStart, ...mr._measureCorners, mr._measureEnd].map((p) => [p.x, p.y]);

describe('a measured line with corners', () => {
  it('gets a corner from each Shift+click, and a plain click ends it', () => {
    click(40, 40);
    click(120, 40, true);
    click(120, 120, true);
    expect(oneShotMapModeSignal.value?.second).toBe(true);
    click(200, 120);
    expect(line()).toEqual([[40, 40], [120, 40], [120, 120], [200, 120]]);
    expect(oneShotMapModeSignal.value).toBeNull();
    expect(lastSent()).toEqual({
      map_id: 'm1', x1_frac: 1000, y1_frac: 2000, x2_frac: 5000, y2_frac: 6000, points: [[3000, 2000], [3000, 6000]],
    });
  });

  it('goes on from a drag that ends with Shift held, and from a finished line', () => {
    fire('mousedown', 40, 40);
    fire('mousemove', 120, 40);
    fire('mouseup', 120, 40, true);
    click(120, 120);
    expect(line()).toEqual([[40, 40], [120, 40], [120, 120]]);
    click(200, 120, true);
    click(200, 40);
    expect(line()).toEqual([[40, 40], [120, 40], [120, 120], [200, 120], [200, 40]]);
  });

  it('starts over with a plain click, and sends no points for a straight line', () => {
    click(40, 40);
    click(120, 40, true);
    click(120, 120);
    click(0, 0);
    click(80, 0);
    expect(line()).toEqual([[0, 0], [80, 0]]);
    expect(lastSent()).not.toHaveProperty('points');
  });

  it('ends at the most corners the others accept', () => {
    click(0, 0);
    for (let i = 0; i <= MAX_CORNERS; i++) click(40, 40 + i, true);
    expect(mr._measureCorners).toHaveLength(MAX_CORNERS);
    expect(oneShotMapModeSignal.value).toBeNull();
  });

  it('goes on with the Add point button by touch, also after a pinch', async () => {
    const tap = async (x, y) => {
      const at = { clientX: x, clientY: y };
      stage._fire('touchstart', { evt: { touches: [at] } });
      stage._fire('touchend', { evt: { touches: [], changedTouches: [at] } });
      await Promise.resolve();
    };
    const view = render(h(MeasureBanner, { ui: { mapRenderer: mr } }));
    const button = () => view.queryByRole('button', { name: 'Add point' });
    await tap(40, 40);
    expect(button()).toBeNull();
    await tap(120, 40);
    await vi.waitFor(() => expect(button()).not.toBeNull());
    fireEvent.click(button());
    await vi.waitFor(() => expect(button()).toBeNull());
    stage._fire('touchstart', { evt: { touches: [{ clientX: 1, clientY: 1 }, { clientX: 90, clientY: 90 }] } });
    await vi.waitFor(() => expect(button()).not.toBeNull());
    fireEvent.click(button());
    await tap(120, 120);
    expect(line().at(0)).toEqual([40, 40]);
    expect(line().at(-1)).toEqual([120, 120]);
    expect(measuredSignal.value).toBe(true);
  });
});

describe('what the line shows', () => {
  const ctx = () => new Proxy({ fillText: vi.fn(), measureText: () => ({ width: 30 }) }, { get: (t, p) => (p in t ? t[p] : () => undefined), set: (t, p, v) => { t[p] = v; return true; } });

  it.each([['Classic', {}], ['Table', { rulerBg: '#fff' }]])('is one label with the total in %s', (_look, colors) => {
    const c = ctx();
    paintMeasureLine(c, { zoom: 1, _colors: colors, state: { map, settings: {} } }, { x: 0, y: 0 }, { x: 80, y: 120 }, [{ x: 80, y: 0 }]);
    expect(c.fillText).toHaveBeenCalledTimes(1);
    expect(c.fillText.mock.calls[0][0]).toBe('25 ft');
  });

  it('follows the corners another user sent', () => {
    showRemoteMeasure(mr, '@o:s', { map_id: 'm1', x1_frac: 0, y1_frac: 0, x2_frac: 5000, y2_frac: 5000, points: [[5000, 0]] });
    expect(mr._remoteMeasures.get('@o:s')).toEqual({ start: { x: 0, y: 0 }, end: { x: 200, y: 100 }, corners: [{ x: 200, y: 0 }] });
  });

  it.each([
    ['no list', 'x'], ['a place off the map', [[10001, 0]]], ['half a place', [[1]]], ['no numbers', [['a', 'b']]],
    ['too many', Array.from({ length: MAX_CORNERS + 1 }, () => [0, 0])],
  ])('ignores a line whose points are %s', (_what, points) => {
    showRemoteMeasure(mr, '@o:s', { map_id: 'm1', x1_frac: 0, y1_frac: 0, x2_frac: 1, y2_frac: 1, points });
    expect(mr._remoteMeasures.size).toBe(0);
  });
});
