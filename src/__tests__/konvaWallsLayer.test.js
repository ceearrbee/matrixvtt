/**
 * Konva walls layer.
 *
 * One Konva.Line per wall for the GM, dashed when sight goes through, and
 * a drawn leaf per door, which players see too when it is shown to them.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { wallsSignal, activeMapIdSignal, mapsSignal } from '../state/signals.js';
import { asksSignal } from '../state/ui-signals.js';
import { createWallsLayer } from '../map/layers/walls.js';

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

function makeMr(isGM = true, extraState = {}) {
  return {
    zoom: 1,
    activeTool: 'pointer',
    drawing: { isActive: false, start: null, current: null },
    state: { isGM: () => isGM, ...extraState },
  };
}

describe('createWallsLayer', () => {
  let stage;
  let dispose;
  let layer;
  let lines;

  beforeEach(() => {
    wallsSignal.value = new Map();
    mapsSignal.value = new Map();
    activeMapIdSignal.value = 'map-a';
    stage = makeStage();
    ({ layer, lines, dispose } = createWallsLayer(stage, makeMr()));
  });

  afterEach(() => {
    dispose?.();
    stage.destroy();
    stage.container()?.remove();
    wallsSignal.value = new Map();
    mapsSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  it('renders a Line for each wall (GM view)', () => {
    wallsSignal.value = new Map([
      ['w1', { id: 'w1', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 } }],
      ['w2', { id: 'w2', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 0, y: 100 } }],
    ]);
    expect(lines.size).toBe(2);
  });

  it('draws a wall that lets sight through dashed', () => {
    wallsSignal.value = new Map([
      ['door', { id: 'door', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 50, y: 0 }, blocks_sight: false }],
    ]);
    const line = lines.get('door');
    const dash = line.dash();
    expect(Array.isArray(dash) && dash.length > 0).toBe(true);
  });

  it('non-GM sees no walls', () => {
    dispose();
    stage.destroy();
    stage = makeStage();
    ({ layer, lines, dispose } = createWallsLayer(stage, makeMr(false)));
    wallsSignal.value = new Map([
      ['w1', { id: 'w1', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 } }],
    ]);
    expect(lines.size).toBe(0);
  });

  const door = (rest) => ({ id: 'p', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 50, y: 0 }, is_portal: true, is_open: false, blocks_sight: true, ...rest });
  const remake = (mr) => {
    dispose(); stage.destroy(); stage = makeStage();
    const made = createWallsLayer(stage, mr);
    ({ layer, lines, dispose } = made);
    return made.doors;
  };
  const show = (rest) => { wallsSignal.value = new Map([['p', door(rest)]]); };

  it('lays the leaf of a closed door in the wall, and turns it out when open', () => {
    const doors = remake(makeMr());
    const turn = () => doors.get('p').findOne('.leaf').rotation();
    show({});
    expect(turn()).toBeCloseTo(0);
    show({ is_open: true, blocks_sight: false });
    expect(turn()).toBeCloseTo(-80);
    expect(lines.size).toBe(0);
  });

  it('marks a door that players do not see, for the GM only', () => {
    const doors = remake(makeMr());
    show({});
    expect(doors.get('p').findOne('.hiddenBadge')).toBeTruthy();
    show({ players_see: true });
    expect(doors.get('p').findOne('.hiddenBadge')).toBeFalsy();
  });

  it('draws players the doors shown to them, and no other wall', () => {
    const doors = remake(makeMr(false));
    show({});
    expect(doors.size).toBe(0);
    show({ players_see: true });
    expect(doors.size).toBe(1);
    show({ players_see: true, is_portal: false });
    expect(doors.size + lines.size).toBe(0);
  });

  it('marks the door a player asks for', () => {
    const doors = remake(makeMr());
    show({ players_see: true });
    asksSignal.value = [{ userId: '@kim:s', kind: 'door', targetId: 'p' }];
    expect(doors.get('p').findOne('.asked')).toBeTruthy();
    asksSignal.value = [];
    expect(doors.get('p').findOne('.asked')).toBeFalsy();
  });

  it('removes wall shapes when entries are deleted', () => {
    wallsSignal.value = new Map([
      ['w1', { id: 'w1', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }],
      ['w2', { id: 'w2', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 0, y: 10 } }],
    ]);
    expect(lines.size).toBe(2);
    wallsSignal.value = new Map([['w1', { id: 'w1', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }]]);
    expect(lines.size).toBe(1);
  });
});

describe('createWallsLayer - per-map scoping', () => {
  let stage, dispose, lines, layer;

  beforeEach(() => {
    wallsSignal.value = new Map();
    mapsSignal.value = new Map();
    activeMapIdSignal.value = 'map-a';
    stage = makeStage();
    ({ layer, lines, dispose } = createWallsLayer(stage, makeMr()));
  });

  afterEach(() => {
    dispose?.();
    stage.destroy();
    stage.container()?.remove();
    wallsSignal.value = new Map();
    mapsSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  it('renders only walls whose map_id matches activeMapId', () => {
    wallsSignal.value = new Map([
      ['w1', { id: 'w1', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 50, y: 0 } }],
      ['w2', { id: 'w2', map_id: 'map-b', p1: { x: 0, y: 0 }, p2: { x: 50, y: 0 } }],
    ]);
    expect(lines.size).toBe(1);
    expect(lines.has('w1')).toBe(true);
  });

  it('hides previous-map walls after activeMapId changes', () => {
    wallsSignal.value = new Map([
      ['w1', { id: 'w1', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 50, y: 0 } }],
    ]);
    expect(lines.size).toBe(1);
    activeMapIdSignal.value = 'map-b';
    expect(lines.size).toBe(0);
  });

  it('clips layer to map bounds when map is loaded', () => {
    expect(layer.clipFunc()).toBeFalsy();

    mapsSignal.value = new Map([
      ['map-a', { id: 'map-a', width_cells: 10, height_cells: 8, cell_px: 50 }],
    ]);
    const fn = layer.clipFunc();
    expect(typeof fn).toBe('function');
    const calls = [];
    fn({ rect: (...args) => calls.push(args) });
    expect(calls).toEqual([[0, 0, 10 * 50, 8 * 50]]);
  });

  it('updates clipFunc when activeMapId changes to a different map', () => {
    mapsSignal.value = new Map([
      ['map-a', { id: 'map-a', width_cells: 10, height_cells: 8, cell_px: 50 }],
      ['map-b', { id: 'map-b', width_cells: 14, height_cells: 14, cell_px: 40 }],
    ]);
    const callsA = [];
    layer.clipFunc()({ rect: (...args) => callsA.push(args) });
    expect(callsA).toEqual([[0, 0, 500, 400]]);

    activeMapIdSignal.value = 'map-b';
    const callsB = [];
    layer.clipFunc()({ rect: (...args) => callsB.push(args) });
    expect(callsB).toEqual([[0, 0, 14 * 40, 14 * 40]]);
  });
});
