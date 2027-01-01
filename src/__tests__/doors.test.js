/** Doors: cut into a wall, opened by the GM, seen by players only when shown, and asked for by a press. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { setupTools } from '../map/input/tools.js';
import { aroundDoor, doorVisible } from '../map/doors.js';
import { uncoverDoors } from '../map/layers/door-leaf.js';
import { WallKindBanner } from '../ui/WallKindBanner.jsx';
import { askToTravel, receiveAsk } from '../map/actions/ask-gm.js';
import { showDoorContextMenu } from '../map/context-menus.js';
import { buildPaletteCommands } from '../ui/palette-commands.js';
import { StateManager } from '../state/StateManager.js';
import { activeMapIdSignal, fogSignal, mapsSignal, pinsSignal } from '../state/signals.js';
import { activeMapToolSignal, asksSignal, drawsDoorsSignal } from '../state/ui-signals.js';
import { toast } from '../ui/notifications.js';
import { EVENT_TYPES } from '../utils/constants.js';

vi.mock('../ui/notifications.js', () => ({ toast: vi.fn(), announce: vi.fn(), ensureToasterMounted: vi.fn() }));

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({ canvas: this }, { get: (t, p) => (p in t ? t[p] : () => undefined), set: (t, p, v) => { t[p] = v; return true; } });
  };
});

const wall = (id, x1, y1, x2, y2, rest = {}) => ({ id, map_id: 'a', p1: { x: x1, y: y1 }, p2: { x: x2, y: y2 }, blocks_sight: true, blocks_movement: true, ...rest });
const door = (id, x1, y1, x2, y2, rest = {}) => wall(id, x1, y1, x2, y2, { is_portal: true, is_open: false, players_see: true, ...rest });
const ends = (walls) => walls.map(({ p1, p2 }) => [p1.x, p1.y, p2.x, p2.y]);

describe('a door in a wall', () => {
  const gap = door('d', 80, 0, 120, 0);

  it.each([
    ['cuts a long wall in two', wall('w', 0, 0, 400, 0), [[0, 0, 80, 0], [120, 0, 400, 0]]],
    ['cuts a wall drawn the other way', wall('w', 400, 0, 0, 0), [[400, 0, 120, 0], [80, 0, 0, 0]]],
    ['shortens a wall that ends in it', wall('w', 0, 0, 100, 0), [[0, 0, 80, 0]]],
    ['takes the place of a wall as long as itself', wall('w', 80, 0, 120, 0), []],
    ['leaves a wall that only touches it', wall('w', 0, 0, 80, 0), [[0, 0, 80, 0]]],
    ['leaves a wall that crosses it', wall('w', 100, -40, 100, 40), [[100, -40, 100, 40]]],
    ['leaves a wall beside it', wall('w', 0, 40, 400, 40), [[0, 40, 400, 40]]],
  ])('%s', (_what, one, left) => {
    expect(ends(aroundDoor(one, gap, 4))).toEqual(left);
  });

  it('is written with its cut in one step, and one undo takes both back', async () => {
    const sm = new StateManager({ userId: '@gm:s', roomId: '!r' });
    sm.powerLevels = { users: { '@gm:s': 100 } };
    sm.yjs.mapsMap.set('a', { id: 'a', width_cells: 10, height_cells: 10, cell_px: 40 });
    sm.yjs.wallsMap.set('w', wall('w', 0, 0, 400, 0));
    sm.yjs.wallsMap.set('other', wall('other', 0, 0, 400, 0, { map_id: 'b' }));
    sm.yjs.undoManager.stopCapturing();
    await sm.addDoor(gap);
    const on = (id) => ends([...sm.yjs.wallsMap.values()].filter((w) => w.map_id === id && !w.is_portal));
    expect(on('a')).toEqual([[0, 0, 80, 0], [120, 0, 400, 0]]);
    expect(on('b')).toHaveLength(1);
    expect(sm.yjs.wallsMap.get('d')).toMatchObject({ is_portal: true, players_see: true });
    sm.yjs.undo();
    expect(on('a')).toEqual([[0, 0, 400, 0]]);
    expect(sm.yjs.wallsMap.has('d')).toBe(false);
  });
});

it('is seen by players only with players_see, so an imported door stays the GM\'s', () => {
  const imported = { ...door('d', 0, 0, 40, 0), players_see: undefined };
  expect([doorVisible(imported, true), doorVisible(imported, false), doorVisible(door('d', 0, 0, 40, 0), false)]).toEqual([true, false, true]);
  expect(doorVisible(wall('w', 0, 0, 40, 0), true)).toBe(false);
});

// The door stands between squares (2,1) and (2,2).
const AT_DOOR = { clientX: 100, clientY: 82 };
const AT_PIN = { clientX: 220, clientY: 60 };
const map = (name) => ({ name, width_cells: 10, height_cells: 10, cell_px: 40 });
let stage;
let mr;
let dispose;
let gm;

beforeEach(() => {
  gm = true;
  mapsSignal.value = new Map([['a', map('Keep')], ['b', map('Crypt')]]);
  pinsSignal.value = new Map(/** @type {any} */ ([
    ['down', { id: 'down', map_id: 'a', col: 5, row: 1, label: 'Stairs', target_pin_id: 'up' }],
    ['up', { id: 'up', map_id: 'b', col: 0, row: 5 }],
    ['note', { id: 'note', map_id: 'a', col: 7, row: 1, label: 'Note' }],
  ]));
  activeMapIdSignal.value = 'a';
  fogSignal.value = new Map([['a', { mode: 'visible', revealed: [] }]]);
  stage = new Konva.Stage({ container: document.body.appendChild(document.createElement('div')), width: 900, height: 400 });
  mr = {
    stage, zoom: 1, panX: 0, panY: 0, activeTool: 'pointer',
    state: {
      tokens: new Map(), walls: new Map([['d', door('d', 80, 80, 120, 80)]]), pins: pinsSignal.value, maps: mapsSignal.value,
      map: map('Keep'), activeMapId: 'a', roomMapId: 'a', isGM: () => gm, widgetManager: { userId: '@sam:s' },
      updateWall: vi.fn(async () => {}), removeWall: vi.fn(async () => {}), addWall: vi.fn(async () => {}), addDoor: vi.fn(async () => {}),
      sendRoomEvent: vi.fn(async () => 'e'),
    },
    setSelectedToken: vi.fn(), showPinContextMenu: vi.fn(), showDoorContextMenu: vi.fn(), showMapContextMenu: vi.fn(), render: vi.fn(),
  };
  dispose = setupTools(mr);
});
afterEach(() => {
  dispose(); stage.destroy(); document.body.innerHTML = ''; vi.clearAllMocks();
  mapsSignal.value = new Map(); pinsSignal.value = new Map(); fogSignal.value = new Map(); activeMapIdSignal.value = null;
  asksSignal.value = []; drawsDoorsSignal.value = false;
});

const click = (at) => stage._fire('click', { evt: { button: 0, ...at } });
const theDoor = () => mr.state.walls.get('d');
const change = (patch) => mr.state.walls.set('d', { ...theDoor(), ...patch });

describe('a GM', () => {
  it('opens and closes a door with a press', () => {
    click(AT_DOOR);
    expect(mr.state.updateWall).toHaveBeenLastCalledWith('d', { is_open: true, blocks_sight: false, blocks_movement: false });
    change({ is_open: true });
    click(AT_DOOR);
    expect(mr.state.updateWall).toHaveBeenLastCalledWith('d', { is_open: false, blocks_sight: true, blocks_movement: true });
    expect(mr.setSelectedToken).not.toHaveBeenCalled();
  });

  it('picks a token that stands on the door first', () => {
    mr.state.tokens.set('t', { id: 't', map_id: 'a', col: 2, row: 2 });
    click({ clientX: 100, clientY: 92 });
    expect(mr.setSelectedToken).toHaveBeenCalledWith('t');
    expect(mr.state.updateWall).not.toHaveBeenCalled();
  });

  it('gets the door\'s own menu on a right-click', () => {
    stage._fire('contextmenu', { evt: { button: 2, ...AT_DOOR } });
    expect(mr.showDoorContextMenu).toHaveBeenCalledWith(expect.objectContaining({ id: 'd' }), 100, 82);
    expect(mr.showMapContextMenu).not.toHaveBeenCalled();
  });

  it('opens, hides and removes a door from that menu', () => {
    const pick = (label) => {
      showDoorContextMenu(mr, theDoor(), 0, 0);
      [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === label).click();
    };
    pick('Open Door');
    expect(mr.state.updateWall).toHaveBeenLastCalledWith('d', { is_open: true, blocks_sight: false, blocks_movement: false });
    pick('Hide from Players');
    expect(mr.state.updateWall).toHaveBeenLastCalledWith('d', { players_see: false });
    pick('Remove Door');
    expect(mr.state.removeWall).toHaveBeenCalledWith('d');
  });

  it('opens the menu of a travel pin with a press, and none for a note', () => {
    click(AT_PIN);
    expect(mr.showPinContextMenu).toHaveBeenCalledWith(expect.objectContaining({ id: 'down' }), 220, 60);
    click({ clientX: 300, clientY: 60 });
    expect(mr.showPinContextMenu).toHaveBeenCalledTimes(1);
  });

  it('draws a door in place of a wall, on top of one too', async () => {
    mr.activeTool = 'wall';
    drawsDoorsSignal.value = true;
    mr.state.walls = new Map([['w', wall('w', 0, 0, 400, 0)]]);
    stage._fire('mousedown', { evt: { button: 0, clientX: 80, clientY: 0 } });
    stage._fire('mouseup', { evt: { button: 0, clientX: 121, clientY: 0 } });
    await vi.waitFor(() => expect(mr.state.addDoor).toHaveBeenCalled());
    expect(mr.state.addDoor.mock.calls[0][0]).toMatchObject({
      p1: { x: 80, y: 0 }, p2: { x: 120, y: 0 }, is_portal: true, is_open: false, players_see: true, blocks_sight: true, blocks_movement: true,
    });
    expect(mr.state.updateWall).not.toHaveBeenCalled();
    expect(mr.state.addWall).not.toHaveBeenCalled();
  });

  it('opens a door whole with the wall tool in hand', () => {
    mr.activeTool = 'wall';
    stage._fire('mousedown', { evt: { button: 0, ...AT_DOOR } });
    expect(mr.state.updateWall).toHaveBeenCalledWith('d', { is_open: true, blocks_sight: false, blocks_movement: false });
  });
});

describe('a player', () => {
  beforeEach(() => { gm = false; });
  const asked = (kind, target_id) => expect(mr.state.sendRoomEvent).toHaveBeenCalledWith(EVENT_TYPES.ASK, { kind, target_id, ts: expect.any(Number) });
  const nothing = () => expect(mr.state.sendRoomEvent).not.toHaveBeenCalled();

  it('asks for a door with a press, and changes nothing', async () => {
    click(AT_DOOR);
    await vi.waitFor(() => asked('door', 'd'));
    expect(mr.state.updateWall).not.toHaveBeenCalled();
  });

  it.each([['hidden from players', { players_see: false }], ['of an old campaign', { players_see: undefined }], ['already open', { is_open: true }]])('gets no answer from a door %s', (_what, patch) => {
    change(patch);
    click(AT_DOOR);
    nothing();
    expect(mr.setSelectedToken).toHaveBeenCalledWith(null);
  });

  it('gets no answer from what lies in the fog, until one side of it is revealed', async () => {
    fogSignal.value = new Map([['a', { mode: 'hidden', revealed: ['9,9'] }]]);
    click(AT_DOOR); click(AT_PIN);
    nothing();
    fogSignal.value = new Map([['a', { mode: 'hidden', revealed: ['2,2'] }]]);
    click(AT_DOOR);
    await vi.waitFor(() => asked('door', 'd'));
  });

  it('sees a found door whole, with no fog on its far half', () => {
    const strokes = () => {
      const ctx = { save() {}, restore() {}, beginPath() {}, moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
      uncoverDoors(/** @type {any} */ (ctx), mr);
      return ctx.lineTo.mock.calls;
    };
    fogSignal.value = new Map([['a', { mode: 'hidden', revealed: ['2,2'] }]]);
    expect(strokes()).toEqual([[120, 80]]);
    fogSignal.value = new Map([['a', { mode: 'hidden', revealed: ['9,9'] }]]);
    expect(strokes()).toEqual([]);
  });

  it('asks to travel with a press on a travel pin, which does not name a map the GM keeps back', async () => {
    click(AT_PIN);
    await vi.waitFor(() => expect(toast).toHaveBeenCalled());
    asked('travel', 'down');
    expect(toast.mock.calls[0][1]).not.toContain('Crypt');
    pinsSignal.value.get('down').shows_map = true;
    askToTravel(mr, 'down');
    await vi.waitFor(() => expect(toast.mock.calls.at(-1)[1]).toContain('Crypt'));
  });

  it('finds the door beside the token in hand in the command palette', async () => {
    const labels = (at) => buildPaletteCommands({ state: mr.state, mapRenderer: mr }, {
      isGM: gm, combatActive: false, selectedToken: { id: 't', name: 'Aria', map_id: 'a', ...at },
    }).map((c) => c.label);
    expect(labels({ col: 2, row: 2 })).toContain('Ask the GM to open the door beside Aria');
    expect(labels({ col: 8, row: 8 })).not.toContain('Ask the GM to open the door beside Aria');
    expect(labels({ col: 2, row: 2 })).toContain('Ask the GM to go through Stairs');
    gm = true;
    expect(labels({ col: 2, row: 2 })).toContain('Open the door beside Aria');
  });
});

describe('an ask for a door that arrives', () => {
  const receive = () => receiveAsk(mr.state, '@kim:s', { kind: 'door', target_id: 'd', ts: Date.now() });

  it('is kept for a closed door that players see', () => {
    receive();
    expect(asksSignal.value).toEqual([{ userId: '@kim:s', kind: 'door', targetId: 'd' }]);
  });

  it.each([['hidden', { players_see: false }], ['open', { is_open: true }], ['on another map', { map_id: 'b' }], ['a plain wall', { is_portal: false }]])('is dropped when it is %s', (_what, patch) => {
    change(patch);
    receive();
    expect(asksSignal.value).toEqual([]);
  });
});

it('is picked over the map while the wall tool is in hand', () => {
  const { queryByRole, getByRole } = render(h(WallKindBanner, {}));
  expect(queryByRole('group')).toBeNull();
  cleanup();
  activeMapToolSignal.value = 'wall';
  render(h(WallKindBanner, {}));
  fireEvent.click(getByRole('button', { name: 'Door' }));
  expect(drawsDoorsSignal.value).toBe(true);
  activeMapToolSignal.value = 'pointer';
  cleanup();
});
