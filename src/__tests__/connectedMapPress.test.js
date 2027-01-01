/** A press on a connected map opens its menu: by mouse, by right-click and by finger, with no tool in hand. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { setupTools } from '../map/input/tools.js';
import { buildPaletteCommands } from '../ui/palette-commands.js';
import { activeMapIdSignal, mapsSignal, pendingPlacementSignal, pinsSignal } from '../state/signals.js';
import { asksSignal } from '../state/ui-signals.js';

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({ canvas: this }, { get: (t, p) => (p in t ? t[p] : () => undefined), set: (t, p, v) => { t[p] = v; return true; } });
  };
});

const map = (name) => ({ name, width_cells: 10, height_cells: 10, cell_px: 40 });
// The other map lies right of the active one, from square 11 on. The point is in both squares and pixels at zoom 1.
const ON_COPY = { clientX: 500, clientY: 100 };
const ON_GAP = { clientX: 420, clientY: 100 };

let stage;
let mr;
let dispose;

beforeEach(() => {
  mapsSignal.value = new Map([['a', map('Keep')], ['b', map('Woods')], ['c', map('Crypt')]]);
  pinsSignal.value = new Map([
    ['out', { map_id: 'a', col: 9, row: 5, target_pin_id: 'back' }],
    ['back', { map_id: 'b', col: 0, row: 5, target_pin_id: 'out' }],
  ]);
  activeMapIdSignal.value = 'a';
  stage = new Konva.Stage({ container: document.body.appendChild(document.createElement('div')), width: 900, height: 400 });
  mr = {
    stage, zoom: 1, panX: 0, panY: 0, activeTool: 'pointer',
    state: {
      tokens: new Map(), pins: pinsSignal.value, maps: mapsSignal.value, map: map('Keep'), activeMapId: 'a', roomMapId: 'a',
      isGM: () => true, previewMap: vi.fn(), switchMap: vi.fn(async () => {}),
    },
    setSelectedToken: vi.fn(), showConnectedMapMenu: vi.fn(), showMapContextMenu: vi.fn(), showConnectMapForm: vi.fn(), render: vi.fn(),
  };
  dispose = setupTools(mr);
});
afterEach(() => {
  dispose(); stage.destroy(); document.body.innerHTML = '';
  mapsSignal.value = new Map(); pinsSignal.value = new Map(); activeMapIdSignal.value = null;
});

const woods = expect.objectContaining({ mapId: 'b' });

describe('a press on a connected map', () => {
  it('opens its menu on a click, and leaves the selection alone', () => {
    stage._fire('click', { evt: { button: 0, ...ON_COPY } });
    expect(mr.showConnectedMapMenu).toHaveBeenCalledWith(woods, 500, 100);
    expect(mr.setSelectedToken).not.toHaveBeenCalled();
  });

  it('opens its menu on a right-click in place of the menu of the map', () => {
    stage._fire('contextmenu', { evt: { button: 2, ...ON_COPY } });
    expect(mr.showConnectedMapMenu).toHaveBeenCalledWith(woods, 500, 100);
    expect(mr.showMapContextMenu).not.toHaveBeenCalled();
  });

  it('opens its menu on a tap, and stops the mouse events that would close it', () => {
    const preventDefault = vi.fn();
    stage._fire('touchstart', { evt: { touches: [ON_COPY] } });
    stage._fire('touchend', { evt: { touches: [], changedTouches: [ON_COPY], cancelable: true, preventDefault } });
    expect(mr.showConnectedMapMenu).toHaveBeenCalledWith(woods, 500, 100);
    expect(preventDefault).toHaveBeenCalled();
  });

  it('counts the point from the map window when the canvas is larger', () => {
    mr.view = { x: 300, y: 0, width: 600, height: 400 };
    vi.spyOn(stage, 'getPointerPosition').mockReturnValue({ x: 800, y: 100 });
    stage._fire('click', { evt: { button: 0, clientX: 800, clientY: 100 } });
    expect(mr.showConnectedMapMenu).toHaveBeenCalledWith(woods, 800, 100);
  });

  it('does nothing beside the copy, or while a ping waits for its place', () => {
    stage._fire('click', { evt: { button: 0, ...ON_GAP } });
    mr._pingMode = true;
    mr.broadcastPing = vi.fn();
    stage._fire('click', { evt: { button: 0, ...ON_COPY } });
    expect(mr.showConnectedMapMenu).not.toHaveBeenCalled();
    expect(mr.broadcastPing).toHaveBeenCalled();
  });
});

describe('Move in hand', () => {
  it('asks to go to the connected map, and leaves the token where it is', async () => {
    mr.state.tokens.set('t', { id: 't', map_id: 'a', col: 2, row: 2 });
    mr.state.updateTokenPosition = vi.fn(async () => {});
    pendingPlacementSignal.value = { kind: 'move-token', tokenId: 't', name: 'Aria' };
    stage._fire('click', { evt: { button: 0, ...ON_COPY } });
    await vi.waitFor(() => expect(asksSignal.value).toMatchObject([{ kind: 'travel', targetId: 'out' }]));
    expect(pendingPlacementSignal.value).toBeNull();
    expect(mr.state.updateTokenPosition).not.toHaveBeenCalled();
    asksSignal.value = [];
  });
});

describe('a player', () => {
  it('gets no menu, and a click there drops the selection as anywhere else', () => {
    mr.state.isGM = () => false;
    pinsSignal.value = new Map([...pinsSignal.value, ['out', { ...pinsSignal.value.get('out'), shows_map: true }]]);
    stage._fire('click', { evt: { button: 0, ...ON_COPY } });
    expect(mr.showConnectedMapMenu).not.toHaveBeenCalled();
    expect(mr.setSelectedToken).toHaveBeenCalledWith(null);
  });
});

describe('the command palette', () => {
  const run = (id) => {
    const commands = buildPaletteCommands({ mapRenderer: mr, state: mr.state }, { isGM: true, combatActive: false });
    commands.find((c) => c.id === id).run();
  };

  it('looks at a connected map, puts it down and connects another', () => {
    run('look-b');
    expect(mr.state.previewMap).toHaveBeenCalledWith('b');
    run('put-down-b');
    expect(mr.state.switchMap).toHaveBeenCalledWith('b');
    run('connect-map');
    expect(mr.showConnectMapForm).toHaveBeenCalled();
  });
});
