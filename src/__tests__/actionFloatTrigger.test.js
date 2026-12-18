/**
 * Live vtt_action events become floats over the target token. This covers
 * the viewer-side rules (hidden tokens, private HP, other maps), the
 * MapRenderer forward, and the one inbound hook every client shares.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { playActionFloat } from '../map/actions/action-float.js';
import { fogSignal } from '../state/signals.js';
import { tokenCentre } from '../map/token-geometry.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { handleDamage } from '../ui/state-updater.js';
import { log } from '../ui/log-panel.js';
import { ChatIntegrator } from '../chat-integrator.js';
import * as reader from '../state/reader.js';
import {
  ACTION_TYPES, ATTACK_OUTCOMES, VTT_EVENTS, VTT_ACTION_FIELD, EVENT_TYPES,
} from '../utils/constants.js';

const ME = '@me:hs';
const GM = '@gm:hs';

const damage = (extra = {}) => ({
  v: 1, type: ACTION_TYPES.DAMAGE, action_id: 'a1', target_token_id: 't-npc', delta: -8, ...extra,
});

function makeMapRenderer({ viewer = ME, gm = false, tokens, fog = { mode: null, revealed: [] } } = {}) {
  const state = {
    powerLevels: { users: gm ? { [viewer]: 100 } : {}, users_default: 0 },
    widgetManager: { userId: viewer },
    map: { id: 'm1', cell_px: 40, grid_type: 'square' },
    tokens: new Map(Object.entries(tokens ?? {
      't-npc': { id: 't-npc', map_id: 'm1', type: 'npc', col: 3, row: 4, size: 1, show_hp: true },
    })),
  };
  fogSignal.value = new Map([['m1', fog]]);
  state.isGM = () => reader.isGM(state);
  state.isTokenVisibleToPlayer = (token, set) => reader.isTokenVisibleToPlayer(state, token, set);
  const addFloat = vi.fn();
  return { mr: { zoom: 1, state, _actionFloatsApi: { addFloat } }, addFloat };
}

describe('tokenCentre', () => {
  const map = { cell_px: 40, grid_type: 'square' };

  it('is the cell centre for a size 1 token', () => {
    expect(tokenCentre(map, { col: 3, row: 4, size: 1 })).toEqual({ x: 140, y: 180 });
  });

  it('is the middle of the bounding box for a larger token', () => {
    expect(tokenCentre(map, { col: 1, row: 1, size: 2 })).toEqual({ x: 80, y: 80 });
  });

  it('uses the grid shape it is given, such as the room default', () => {
    const plain = { cell_px: 40 };
    expect(tokenCentre(plain, { col: 0, row: 0, size: 1 }, 'hex_pointy')).toEqual({ x: 0, y: 40 });
  });

  it('is null without grid coordinates', () => {
    expect(tokenCentre(map, { size: 1 })).toBeNull();
    expect(tokenCentre(map, { col: 'a', row: 1 })).toBeNull();
    expect(tokenCentre(map, null)).toBeNull();
  });
});

describe('playActionFloat placement and text', () => {
  it('floats the damage number from the top of the target token', () => {
    const { mr, addFloat } = makeMapRenderer();
    playActionFloat(mr, damage());
    // Cell (3,4) centre is (140,180); a size 1 token is drawn with radius 15.
    expect(addFloat).toHaveBeenCalledWith(140, 165, '-8', 'DANGER');
  });

  it('starts above the top edge of a larger token', () => {
    const { mr, addFloat } = makeMapRenderer({
      tokens: { 't-npc': { id: 't-npc', map_id: 'm1', type: 'npc', col: 1, row: 1, size: 3, show_hp: true } },
    });
    playActionFloat(mr, damage());
    // Centre (100,100), radius 3 * 40 / 2 - 2 = 58.
    expect(addFloat).toHaveBeenCalledWith(100, 42, '-8', 'DANGER');
  });

  it('floats "miss" for a missed attack', () => {
    const { mr, addFloat } = makeMapRenderer();
    playActionFloat(mr, { ...damage(), type: ACTION_TYPES.ATTACK, outcome: ATTACK_OUTCOMES.MISS, delta: undefined });
    expect(addFloat).toHaveBeenCalledWith(140, 165, 'miss', 'NEUTRAL');
  });

  it('floats nothing for a hit attack', () => {
    const { mr, addFloat } = makeMapRenderer();
    playActionFloat(mr, { ...damage(), type: ACTION_TYPES.ATTACK, outcome: ATTACK_OUTCOMES.HIT });
    expect(addFloat).not.toHaveBeenCalled();
  });

  it('does nothing when the layer is not built', () => {
    const { mr } = makeMapRenderer();
    mr._actionFloatsApi = null;
    expect(() => playActionFloat(mr, damage())).not.toThrow();
  });

  it('does nothing for a token the client does not have', () => {
    const { mr, addFloat } = makeMapRenderer();
    playActionFloat(mr, damage({ target_token_id: 'gone' }));
    expect(addFloat).not.toHaveBeenCalled();
  });

  it('does nothing for a token on another map', () => {
    const { mr, addFloat } = makeMapRenderer({
      tokens: { 't-npc': { id: 't-npc', map_id: 'm2', type: 'npc', col: 3, row: 4, show_hp: true } },
    });
    playActionFloat(mr, damage());
    expect(addFloat).not.toHaveBeenCalled();
  });
});

describe('playActionFloat hidden tokens', () => {
  const hidden = {
    't-npc': { id: 't-npc', map_id: 'm1', type: 'npc', col: 3, row: 4, size: 1, show_hp: true, visible: false },
  };

  it('shows a player nothing over a hidden token', () => {
    const { mr, addFloat } = makeMapRenderer({ tokens: hidden });
    playActionFloat(mr, damage());
    expect(addFloat).not.toHaveBeenCalled();
  });

  it('shows the GM the float over a hidden token', () => {
    const { mr, addFloat } = makeMapRenderer({ tokens: hidden, viewer: GM, gm: true });
    playActionFloat(mr, damage());
    expect(addFloat).toHaveBeenCalledTimes(1);
  });

  it('shows a player nothing over a token on the GM layer', () => {
    const { mr, addFloat } = makeMapRenderer({
      tokens: { 't-npc': { id: 't-npc', map_id: 'm1', type: 'npc', col: 3, row: 4, show_hp: true, layer: 'gm' } },
    });
    playActionFloat(mr, damage());
    expect(addFloat).not.toHaveBeenCalled();
  });

  it('shows a player nothing over a token in unrevealed fog', () => {
    const { mr, addFloat } = makeMapRenderer({ fog: { mode: 'hidden', revealed: ['0,0'] } });
    playActionFloat(mr, damage());
    expect(addFloat).not.toHaveBeenCalled();
  });

  it('shows a player the float over a token in revealed fog', () => {
    const { mr, addFloat } = makeMapRenderer({ fog: { mode: 'hidden', revealed: ['3,4'] } });
    playActionFloat(mr, damage());
    expect(addFloat).toHaveBeenCalledTimes(1);
  });

  it('shows the owner the float over their own hidden token', () => {
    const owned = { 't-npc': { ...hidden['t-npc'], owner_user_id: ME } };
    const { mr, addFloat } = makeMapRenderer({ tokens: owned });
    playActionFloat(mr, damage());
    expect(addFloat).toHaveBeenCalledTimes(1);
  });
});

describe('playActionFloat private HP', () => {
  const privateNpc = {
    't-npc': { id: 't-npc', map_id: 'm1', type: 'npc', col: 3, row: 4, size: 1 },
  };

  it('shows another player "hit" without the number', () => {
    const { mr, addFloat } = makeMapRenderer({ tokens: privateNpc });
    playActionFloat(mr, damage());
    expect(addFloat.mock.calls[0].slice(2)).toEqual(['hit', 'DANGER']);
  });

  it('shows the GM the number even though the payload has no hp', () => {
    const { mr, addFloat } = makeMapRenderer({ tokens: privateNpc, viewer: GM, gm: true });
    playActionFloat(mr, damage());
    expect(addFloat.mock.calls[0].slice(2)).toEqual(['-8', 'DANGER']);
  });

  it('shows the token owner the number', () => {
    const owned = { 't-npc': { ...privateNpc['t-npc'], owner_user_id: ME } };
    const { mr, addFloat } = makeMapRenderer({ tokens: owned });
    playActionFloat(mr, damage());
    expect(addFloat.mock.calls[0].slice(2)).toEqual(['-8', 'DANGER']);
  });

  it('shows "hit" for a PC with show_hp false and the number for a PC with it on', () => {
    const pc = (show_hp) => ({ 't-npc': { id: 't-npc', map_id: 'm1', type: 'pc', col: 3, row: 4, show_hp } });
    const hiddenHp = makeMapRenderer({ tokens: pc(false), viewer: '@other:hs' });
    const shownHp = makeMapRenderer({ tokens: pc(undefined), viewer: '@other:hs' });
    playActionFloat(hiddenHp.mr, damage());
    playActionFloat(shownHp.mr, damage());
    expect(hiddenHp.addFloat.mock.calls[0][2]).toBe('hit');
    expect(shownHp.addFloat.mock.calls[0][2]).toBe('-8');
  });

  it('decides from the token, so an hp field in the payload changes nothing', () => {
    const { mr, addFloat } = makeMapRenderer({ tokens: privateNpc });
    playActionFloat(mr, damage({ hp: { after: 14, max: 22 } }));
    expect(addFloat.mock.calls[0][2]).toBe('hit');
  });

  it('shows "healed" for a heal on a private-HP token', () => {
    const { mr, addFloat } = makeMapRenderer({ tokens: privateNpc });
    playActionFloat(mr, { ...damage(), type: ACTION_TYPES.HEAL, delta: 5 });
    expect(addFloat.mock.calls[0].slice(2)).toEqual(['healed', 'GOOD']);
  });
});

describe('MapRenderer.showActionFloat', () => {
  it('forwards to the float layer through the renderer', async () => {
    const { MapRenderer } = await import('../map-renderer.js');
    const { mr, addFloat } = makeMapRenderer();
    MapRenderer.prototype.showActionFloat.call(mr, damage());
    expect(addFloat).toHaveBeenCalledWith(140, 165, '-8', 'DANGER');
  });
});

describe('logInboundChat float hook', () => {
  function makeUi() {
    return {
      widgetManager: { userId: ME },
      _seenLogEventIds: new Set(),
      state: {
        isGM: () => false,
        powerLevels: { users: { [GM]: 100 } },
        tokens: new Map(),
        characters: new Map(),
        roomMembers: [{ userId: GM, displayname: 'GM' }],
      },
      _findTokenForSender: () => null,
      _log: vi.fn(),
      mapRenderer: { showSpeechBubble: vi.fn(), showActionFloat: vi.fn() },
    };
  }
  const detail = (extra = {}) => ({
    sender: GM, body: 'Zombie takes 8 damage.', historical: false, eventId: '$e1', vttAction: damage(), ...extra,
  });

  it('floats a live action once', () => {
    const ui = makeUi();
    logInboundChat(ui, detail());
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledTimes(1);
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledWith(damage());
  });

  it('does not float history backfill', () => {
    const ui = makeUi();
    logInboundChat(ui, detail({ historical: true }));
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
    expect(ui._log).toHaveBeenCalledTimes(1);
  });

  it('does not float plain chat', () => {
    const ui = makeUi();
    logInboundChat(ui, detail({ vttAction: null }));
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
  });

  it('does not float an action this viewer may not see', () => {
    const ui = makeUi();
    logInboundChat(ui, detail({ vttVisibility: 'gm' }));
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
  });

  it('does not float an event the log already holds', () => {
    const ui = makeUi();
    ui._seenLogEventIds.add('$e1');
    logInboundChat(ui, detail());
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
  });

  it('copes with no map renderer yet', () => {
    const ui = makeUi();
    ui.mapRenderer = null;
    expect(() => logInboundChat(ui, detail())).not.toThrow();
  });
});

describe('the acting client floats its own echo once', () => {
  let onChat;
  afterEach(() => window.removeEventListener(VTT_EVENTS.CHAT_MESSAGE, onChat));

  function makeRoom({ announce = true } = {}) {
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      widgetManager: { userId: ME },
      state: {
        isGM: () => false,
        powerLevels: { users: { [ME]: 100, [GM]: 100 } },
        roomMembers: [],
        characters: new Map(),
        tokens: new Map([['t1', { id: 't1', name: 'Zombie', type: 'npc', show_hp: true }]]),
        settings: { performance: { enable_chat_announcements: announce } },
        recordDamage: vi.fn(),
      },
      mapRenderer: { showSpeechBubble: vi.fn(), showActionFloat: vi.fn() },
      _findTokenForSender: () => null,
      _toast: vi.fn(),
    };
    ui._log = (kind, html, opts) => log(ui, kind, html, opts);
    let n = 0;
    ui.state.sendRoomEvent = vi.fn(async (type, content) => {
      const event_id = `$echo${++n}`;
      await Promise.resolve();
      chat.handleTimelineEvent({ type, sender: ME, event_id, content });
      return { event_id };
    });
    const chat = new ChatIntegrator({ userId: ME }, ui.state);
    ui.chat = chat;
    onChat = (e) => logInboundChat(ui, e.detail);
    window.addEventListener(VTT_EVENTS.CHAT_MESSAGE, onChat);
    return ui;
  }

  const settle = () => new Promise((r) => setTimeout(r, 0));
  const hit = { tokenId: 't1', tokenName: 'Zombie', damage: 8, newHp: 14, maxHp: 22 };

  it('floats the damage from the echo, with the payload the sender built', async () => {
    const ui = makeRoom();
    await handleDamage(ui, { detail: hit });
    await settle();
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledTimes(1);
    expect(ui.mapRenderer.showActionFloat.mock.calls[0][0]).toMatchObject({
      type: ACTION_TYPES.DAMAGE, target_token_id: 't1', delta: -8,
    });
  });

  it('floats nothing again when the same echo is redelivered', async () => {
    const ui = makeRoom();
    await handleDamage(ui, { detail: hit });
    await settle();
    const [, content] = ui.state.sendRoomEvent.mock.calls[0];
    await ui.chat.handleTimelineEvent({ type: EVENT_TYPES.ROOM_MESSAGE, sender: ME, event_id: '$echo1', content });
    await settle();
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledTimes(1);
  });

  it('floats once from the action event echo while announcements are off', async () => {
    const ui = makeRoom({ announce: false });
    await handleDamage(ui, { detail: hit });
    await settle();
    expect(ui.state.sendRoomEvent.mock.calls[0][0]).toBe(EVENT_TYPES.ACTION_EVENT);
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledTimes(1);
    expect(ui.mapRenderer.showActionFloat.mock.calls[0][0]).toMatchObject({
      type: ACTION_TYPES.DAMAGE, target_token_id: 't1', delta: -8,
    });
  });

  it('floats a remote client the same payload from its own echo path', async () => {
    const ui = makeRoom();
    const content = {
      msgtype: 'm.text', body: 'Zombie takes 8 damage.', [VTT_ACTION_FIELD]: damage({ target_token_id: 't1' }),
    };
    await ui.chat.handleTimelineEvent({ type: EVENT_TYPES.ROOM_MESSAGE, sender: GM, event_id: '$r1', content });
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledTimes(1);
  });
});
