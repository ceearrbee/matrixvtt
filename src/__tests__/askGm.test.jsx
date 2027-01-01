/** A player asks to go to a connected map or to open a door, and only a GM can say yes. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, screen, fireEvent } from '@testing-library/preact';
import { AskStrip } from '../ui/AskStrip.jsx';
import { askToTravel, receiveAsk } from '../map/actions/ask-gm.js';
import { announce } from '../ui/notifications.js';
import { runTravel } from '../map/actions/pin-travel.js';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { buildPaletteCommands } from '../ui/palette-commands.js';
import { asksSignal } from '../state/ui-signals.js';
import { activeMapIdSignal, mapsSignal, pinsSignal } from '../state/signals.js';
import { EVENT_TYPES } from '../utils/constants.js';

vi.mock('../map/actions/pin-travel.js', async (original) => ({ ...(await original()), runTravel: vi.fn() }));
vi.mock('../ui/notifications.js', () => ({ toast: vi.fn(), announce: vi.fn(), ensureToasterMounted: vi.fn() }));

const GM = '@gm:s';
const SAM = '@sam:s';
const KIM = '@kim:s';
const size = (name) => ({ name, width_cells: 10, height_cells: 10, cell_px: 40 });

function stateFor(userId) {
  return /** @type {any} */ ({
    isGM: () => userId === GM, widgetManager: { userId }, activeMapId: 'a', roomMapId: 'a',
    pins: pinsSignal.value, maps: mapsSignal.value, tokens: new Map(),
    roomMembers: [{ userId: SAM, displayname: 'Sam' }, { userId: KIM, displayname: 'Kim' }],
    sendRoomEvent: vi.fn(async () => 'e'),
  });
}
const ask = (sender, targetId = 'out', rest = {}) => ({
  type: EVENT_TYPES.ASK, sender, content: { kind: 'travel', target_id: targetId, ts: Date.now(), ...rest },
});
const receive = (state, event) => receiveAsk(state, event.sender, event.content);

beforeEach(() => {
  mapsSignal.value = new Map([['a', size('Keep')], ['b', size('Woods')]]);
  pinsSignal.value = new Map(/** @type {any} */ ([
    ['out', { id: 'out', map_id: 'a', col: 9, row: 5, target_pin_id: 'back', shows_map: true }],
    ['back', { id: 'back', map_id: 'b', col: 0, row: 5, target_pin_id: 'out' }],
    ['note', { id: 'note', map_id: 'a', col: 1, row: 1 }],
  ]));
  activeMapIdSignal.value = 'a';
});
afterEach(() => {
  cleanup(); vi.clearAllMocks();
  asksSignal.value = [];
  mapsSignal.value = new Map(); pinsSignal.value = new Map(); activeMapIdSignal.value = null;
});

describe('asking', () => {
  it('sends the ask of a player to the room', async () => {
    const state = stateFor(SAM);
    askToTravel({ state }, 'out');
    await vi.waitFor(() => expect(state.sendRoomEvent).toHaveBeenCalledWith(EVENT_TYPES.ASK, { kind: 'travel', target_id: 'out', ts: expect.any(Number) }));
    expect(asksSignal.value).toEqual([]);
  });

  it('puts the question to a GM at once, and sends nothing', () => {
    const state = stateFor(GM);
    askToTravel({ state }, 'out');
    expect(state.sendRoomEvent).not.toHaveBeenCalled();
    expect(asksSignal.value).toEqual([{ userId: GM, kind: 'travel', targetId: 'out' }]);
  });

  it('has a command for the keyboard, for each map a player sees', () => {
    const state = stateFor(SAM);
    const mr = { state };
    const commands = () => buildPaletteCommands({ state, mapRenderer: mr }, { isGM: false, combatActive: false }).map((c) => c.label);
    expect(commands()).toContain('Ask the GM to go to Woods');
    pinsSignal.value = new Map([...pinsSignal.value, ['out', { ...pinsSignal.value.get('out'), shows_map: false }]]);
    expect(commands()).not.toContain('Ask the GM to go to Woods');
  });
});

describe('receiving an ask', () => {
  it('reaches a GM through the room events, and nobody else', async () => {
    for (const [me, expected] of [[SAM, []], [GM, [{ userId: KIM, kind: 'travel', targetId: 'out' }]]]) {
      await handleTimelineEvent({ state: stateFor(me), clientManager: { userId: me } }, ask(KIM));
      expect(asksSignal.value).toEqual(expected);
    }
  });

  it('keeps the last ask of each player', () => {
    const state = stateFor(GM);
    for (const sender of [SAM, KIM, SAM]) receive(state, ask(sender));
    expect(asksSignal.value.map((a) => a.userId)).toEqual([KIM, SAM]);
  });

  it.each([
    ['a pin that is gone', ask(SAM, 'gone')],
    ['a pin that leads nowhere', ask(SAM, 'note')],
    ['a pin on another map', ask(SAM, 'back')],
    ['an unknown kind', ask(SAM, 'out', { kind: 'teleport' })],
    ['a target that is no text', ask(SAM, /** @type {any} */ (7))],
    ['an ask that waited on the server', ask(SAM, 'out', { ts: Date.now() - 3_600_000 })],
    ['no sender', ask(undefined)],
  ])('drops %s', (_what, event) => {
    receive(stateFor(GM), event);
    expect(asksSignal.value).toEqual([]);
  });

  it('drops an ask from room history', async () => {
    await handleTimelineEvent({ state: stateFor(GM), clientManager: { userId: GM } }, { ...ask(SAM), _historical: true });
    expect(asksSignal.value).toEqual([]);
  });
});

describe('the question', () => {
  const show = () => {
    const state = stateFor(GM);
    const mapRenderer = { state };
    render(h(AskStrip, { ui: { state, mapRenderer } }));
    return mapRenderer;
  };

  it('names the player and the map, and yes moves the party and settles every ask', () => {
    asksSignal.value = [{ userId: SAM, kind: 'travel', targetId: 'out' }, { userId: KIM, kind: 'travel', targetId: 'out' }];
    const mr = show();
    expect(screen.getByRole('region', { name: 'Travel' }).textContent).toContain('Sam asks to go to Woods. Move the party there?');
    expect(announce).toHaveBeenCalledWith(expect.anything(), 'Sam asks to go to Woods. Move the party there?');
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(runTravel).toHaveBeenCalledWith(mr, expect.objectContaining({ id: 'out' }));
    expect(asksSignal.value).toEqual([]);
  });

  it('goes on to the next ask after a no', async () => {
    asksSignal.value = [{ userId: SAM, kind: 'travel', targetId: 'out' }, { userId: KIM, kind: 'travel', targetId: 'out' }];
    show();
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(await screen.findByText(/^Kim asks/)).toBeTruthy();
    expect(runTravel).not.toHaveBeenCalled();
  });

  it('asks a GM about their own drop without a name', () => {
    asksSignal.value = [{ userId: GM, kind: 'travel', targetId: 'out' }];
    show();
    expect(screen.getByRole('region', { name: 'Travel' }).textContent).toContain('Move the party to Woods?');
  });

  it('opens a door on yes, and leaves the asks for anything else', () => {
    const state = stateFor(GM);
    state.walls = new Map([['d', { id: 'd', map_id: 'a', is_portal: true, is_open: false, players_see: true }]]);
    state.updateWall = vi.fn(async () => {});
    const travel = { userId: '@jo:s', kind: 'travel', targetId: 'out' };
    asksSignal.value = [{ userId: SAM, kind: 'door', targetId: 'd' }, { userId: KIM, kind: 'door', targetId: 'd' }, travel];
    render(h(AskStrip, { ui: { state, mapRenderer: { state } } }));
    expect(screen.getByRole('region', { name: 'Door' }).textContent).toContain('Sam asks to open the marked door. Open it?');
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(state.updateWall).toHaveBeenCalledWith('d', { is_open: true, blocks_sight: false, blocks_movement: false });
    expect(asksSignal.value).toEqual([travel]);
  });

  it('is gone when its pin is', () => {
    asksSignal.value = [{ userId: SAM, kind: 'travel', targetId: 'gone' }];
    show();
    expect(screen.queryByRole('region', { name: 'Travel' })).toBeNull();
  });
});
