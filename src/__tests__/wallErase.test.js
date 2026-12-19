/**
 * Erase tool removes walls under the cursor (GM-only).
 */

import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import Konva from 'konva';
import { setupTools } from '../map/input/tools.js';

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

function makeRig({ isGM = true, walls = [], drawings = [], templates = [], lights = [], pins = [], activeMapId } = {}) {
  const wallMap = new Map();
  for (const w of walls) wallMap.set(w.id, w);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const stage = new Konva.Stage({ container, width: 400, height: 300 });
  const mr = {
    stage, zoom: 1, panX: 0, panY: 0,
    activeTool: 'erase',
    _spaceDown: false,
    state: {
      drawings,
      walls: wallMap,
      templates: new Map(templates.map((t) => [t.id, t])),
      lights: new Map(lights.map((l) => [l.id, l])),
      pins: new Map(pins.map((p) => [p.id, p])),
      paths: new Map(),
      activeMapId,
      tokens: new Map(),
      map: { cell_px: 40 },
      isGM: () => isGM,
      canRemoveMark: (s) => isGM || s.author_id === '@me:s',
      removeDrawing: vi.fn().mockResolvedValue(undefined),
      removeWall: vi.fn().mockResolvedValue(undefined),
      removeTemplate: vi.fn().mockResolvedValue(undefined),
      removeLight: vi.fn().mockResolvedValue(undefined),
    },
    showPinContextMenu: vi.fn(),
    render: vi.fn(),
    _getTokenRadius: () => 15,
  };
  const dispose = setupTools(mr);
  return { stage, mr, container, dispose };
}

const wall = { id: 'w1', p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 } };

describe('erase tool + walls', () => {
  let rig;
  afterEach(() => { rig?.dispose(); rig?.stage.destroy(); rig?.container.remove(); });

  it('GM erase-click near a wall removes it', async () => {
    rig = makeRig({ walls: [wall] });
    rig.stage._fire('mousedown', { evt: { button: 0, clientX: 50, clientY: 2 }, target: rig.stage });
    await Promise.resolve(); await Promise.resolve();
    expect(rig.mr.state.removeWall).toHaveBeenCalledWith('w1');
  });

  it('GM erase-click far from any wall does nothing', async () => {
    rig = makeRig({ walls: [wall] });
    rig.stage._fire('mousedown', { evt: { button: 0, clientX: 500, clientY: 500 }, target: rig.stage });
    await Promise.resolve(); await Promise.resolve();
    expect(rig.mr.state.removeWall).not.toHaveBeenCalled();
  });

  it('non-GM cannot erase walls', async () => {
    rig = makeRig({ isGM: false, walls: [wall] });
    rig.stage._fire('mousedown', { evt: { button: 0, clientX: 50, clientY: 2 }, target: rig.stage });
    await Promise.resolve(); await Promise.resolve();
    expect(rig.mr.state.removeWall).not.toHaveBeenCalled();
  });

  it('drawings take priority over walls when both overlap', async () => {
    const stroke = { id: 'd1', type: 'line', width: 3, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] };
    rig = makeRig({ walls: [wall], drawings: [stroke] });
    rig.stage._fire('mousedown', { evt: { button: 0, clientX: 50, clientY: 1 }, target: rig.stage });
    await Promise.resolve(); await Promise.resolve();
    expect(rig.mr.state.removeDrawing).toHaveBeenCalledWith('d1');
    expect(rig.mr.state.removeWall).not.toHaveBeenCalled();
  });
});

describe('erase tool as a player', () => {
  let rig;
  afterEach(() => { rig?.dispose(); rig?.stage.destroy(); rig?.container.remove(); });

  const line = (id, author_id) => ({ id, author_id, type: 'line', width: 3, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] });
  const click = async () => {
    rig.stage._fire('mousedown', { evt: { button: 0, clientX: 50, clientY: 1 }, target: rig.stage });
    await Promise.resolve(); await Promise.resolve();
  };

  it('erases the player\'s own stroke under another user\'s', async () => {
    rig = makeRig({ isGM: false, drawings: [line('theirs', '@other:s'), line('mine', '@me:s')] });
    await click();
    expect(rig.mr.state.removeDrawing).toHaveBeenCalledWith('mine');
  });

  it('leaves another user\'s stroke alone', async () => {
    rig = makeRig({ isGM: false, drawings: [line('theirs', '@other:s')] });
    await click();
    expect(rig.mr.state.removeDrawing).not.toHaveBeenCalled();
  });
});

describe('tools on a map that is not the open one', () => {
  let rig;
  afterEach(() => { rig?.dispose(); rig?.stage.destroy(); rig?.container.remove(); });

  const onMap = (map_id, item) => ({ ...item, map_id });
  const press = async (x = 50, y = 1) => {
    rig.stage._fire('mousedown', { evt: { button: 0, clientX: x, clientY: y }, target: rig.stage });
    await Promise.resolve(); await Promise.resolve();
  };

  it('erase leaves a stroke on another map alone and removes the one on this map', async () => {
    const line = (id, map_id) => onMap(map_id, { id, type: 'line', width: 3, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] });
    rig = makeRig({ activeMapId: 'm1', drawings: [line('away', 'm2'), line('here', 'm1')] });
    await press();
    expect(rig.mr.state.removeDrawing).toHaveBeenCalledTimes(1);
    expect(rig.mr.state.removeDrawing).toHaveBeenCalledWith('here');
  });

  it('erase leaves a wall on another map alone', async () => {
    rig = makeRig({ activeMapId: 'm1', walls: [onMap('m2', wall)] });
    await press();
    expect(rig.mr.state.removeWall).not.toHaveBeenCalled();
  });

  it('erase leaves a template and a light on another map alone', async () => {
    rig = makeRig({
      activeMapId: 'm1',
      templates: [onMap('m2', { id: 'tp', shape: 'circle', radius: 1, origin: { col: 0, row: 0 } })],
      lights: [onMap('m2', { id: 'lt', x: 0, y: 0, radius_px: 80 })],
    });
    await press(2, 2);
    expect(rig.mr.state.removeTemplate).not.toHaveBeenCalled();
    expect(rig.mr.state.removeLight).not.toHaveBeenCalled();
  });

  it('erase still removes a template and a light on this map', async () => {
    rig = makeRig({
      activeMapId: 'm1',
      templates: [onMap('m1', { id: 'tp', shape: 'circle', radius: 1, origin: { col: 5, row: 5 } })],
      lights: [onMap('m1', { id: 'lt', x: 0, y: 0, radius_px: 80 })],
    });
    await press(2, 2);
    expect(rig.mr.state.removeLight).toHaveBeenCalledWith('lt');
    rig.stage._fire('mousedown', { evt: { button: 0, clientX: 200, clientY: 200 }, target: rig.stage });
    await Promise.resolve(); await Promise.resolve();
    expect(rig.mr.state.removeTemplate).toHaveBeenCalledWith('tp');
  });

  it('a right click opens the menu of a pin on this map, not one on another map', () => {
    rig = makeRig({
      activeMapId: 'm1',
      pins: [onMap('m2', { id: 'away', col: 0, row: 0, label: 'Far' }), onMap('m1', { id: 'here', col: 0, row: 0, label: 'Near' })],
    });
    rig.stage._fire('contextmenu', { evt: { clientX: 20, clientY: 20, preventDefault() {} }, target: rig.stage });
    expect(rig.mr.showPinContextMenu).toHaveBeenCalledTimes(1);
    expect(rig.mr.showPinContextMenu.mock.calls[0][0]).toMatchObject({ id: 'here' });
  });
});
