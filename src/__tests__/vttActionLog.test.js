/**
 * The echoed Matrix event is the single log entry for combat results.
 * A local COMBAT row stays only when the announcement was not sent.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleDamage, handleHeal } from '../ui/state-updater.js';
import { resolveAttack } from '../ui/attack-modal.js';
import { applyDamageToTokens } from '../map/actions/combat.js';
import { nextTurn } from '../ui/combat/turn-flow.js';
import { rollInitiative } from '../ui/combat/start-combat.js';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { log, loadMoreHistory } from '../ui/log-panel.js';
import { ChatIntegrator } from '../chat-integrator.js';
import {
  ACTION_TYPES, ATTACK_OUTCOMES, LOG_KINDS, VTT_EVENTS, VTT_ACTION_FIELD, EVENT_TYPES,
} from '../utils/constants.js';

const ME = '@me:hs';

function combatRows(ui) {
  return ui._log.mock.calls.filter(([kind]) => kind === LOG_KINDS.COMBAT);
}

describe('handleDamage / handleHeal local row', () => {
  function makeUi(announce) {
    return {
      state: { recordDamage: vi.fn(), tokens: new Map([['t1', { type: 'pc', show_hp: true }]]) },
      widgetManager: { userId: ME },
      _log: vi.fn(),
      _toast: vi.fn(),
      mapRenderer: { showActionFloat: vi.fn() },
      chat: { announceDamage: announce, announceHeal: announce },
    };
  }
  const damage = { tokenId: 't1', tokenName: 'Hero', damage: 5, newHp: 7, maxHp: 12 };
  const heal = { tokenId: 't1', tokenName: 'Hero', heal: 4, newHp: 11, maxHp: 12 };

  it('drops the local damage row when the announcement was sent', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(true));
    await handleDamage(ui, { detail: damage });
    expect(combatRows(ui)).toHaveLength(0);
  });

  it('drops the local heal row when the announcement was sent', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(true));
    await handleHeal(ui, { detail: heal });
    expect(combatRows(ui)).toHaveLength(0);
  });

  it('keeps the local damage row when announcements are off', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(false));
    await handleDamage(ui, { detail: damage });
    expect(combatRows(ui)).toHaveLength(1);
    expect(combatRows(ui)[0][1]).toContain('takes <b>5</b> damage');
  });

  it('keeps the local heal row when announcements are off', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(false));
    await handleHeal(ui, { detail: heal });
    expect(combatRows(ui)).toHaveLength(1);
  });

  it('keeps the local row when the announcement throws', async () => {
    const ui = makeUi(vi.fn().mockRejectedValue(new Error('offline')));
    await handleDamage(ui, { detail: damage });
    expect(combatRows(ui)).toHaveLength(1);
    expect(ui._toast).toHaveBeenCalled();
  });

  it('keeps the local row when no chat is wired', async () => {
    const ui = makeUi(vi.fn());
    ui.chat = null;
    await handleDamage(ui, { detail: damage });
    await handleHeal(ui, { detail: heal });
    expect(combatRows(ui)).toHaveLength(2);
  });

  it('floats the damage locally and keeps its action on the row when announcements are off', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(false));
    await handleDamage(ui, { detail: { ...damage, action: { action_id: 'act-1', actor_token_id: 'tok-a' } } });
    const expected = {
      v: 1, type: ACTION_TYPES.DAMAGE, action_id: 'act-1', actor_token_id: 'tok-a',
      target_token_id: 't1', delta: -5, hp: { after: 7, max: 12 },
    };
    expect(combatRows(ui)[0][2]).toEqual({ action: expected });
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledWith(expected);
  });

  it('floats the heal locally and keeps its action on the row when announcements are off', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(false));
    await handleHeal(ui, { detail: heal });
    const action = combatRows(ui)[0][2].action;
    expect(action).toMatchObject({ type: ACTION_TYPES.HEAL, target_token_id: 't1', delta: 4, hp: { after: 11, max: 12 } });
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledWith(action);
  });

  it('floats locally when the announcement throws', async () => {
    const ui = makeUi(vi.fn().mockRejectedValue(new Error('offline')));
    await handleDamage(ui, { detail: damage });
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledOnce();
  });

  it('leaves the float to the echo when the announcement was sent', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(true));
    await handleDamage(ui, { detail: damage });
    await handleHeal(ui, { detail: heal });
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
  });

  it('omits hit points from the local action for an HP-private token', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(false));
    ui.state.tokens.set('t1', { type: 'npc', show_hp: false });
    await handleDamage(ui, { detail: damage });
    expect(combatRows(ui)[0][2].action).not.toHaveProperty('hp');
  });

  it('passes the attack action_id and the target token to the announcement', async () => {
    const announce = vi.fn().mockResolvedValue(true);
    const ui = makeUi(announce);
    await handleDamage(ui, {
      detail: { ...damage, action: { action_id: 'act-1', actor_token_id: 'tok-a' } },
    });
    expect(announce).toHaveBeenCalledWith('Hero', 5, 7, 12, {
      showHp: true,
      action: { action_id: 'act-1', actor_token_id: 'tok-a', target_token_id: 't1' },
    });
  });

  it('passes only the target token when the damage has no attack behind it', async () => {
    const announce = vi.fn().mockResolvedValue(true);
    const ui = makeUi(announce);
    await handleHeal(ui, { detail: heal });
    expect(announce.mock.calls[0][4].action).toEqual({ target_token_id: 't1' });
  });
});

describe('applyDamageToTokens forwards the action to the event', () => {
  function makeMr() {
    const tokens = new Map([['t1', { id: 't1', name: 'Zombie', hp_current: 20, hp_max: 22 }]]);
    const state = {
      tokens,
      sendStateEvent: vi.fn().mockResolvedValue(undefined),
      widgetManager: { sendRoomEvent: vi.fn().mockResolvedValue(undefined) },
    };
    state.updateToken = async (id, t) => { tokens.set(id, t); };
    return { state, render: vi.fn() };
  }
  let seen;
  let listener;
  beforeEach(() => {
    seen = [];
    listener = (e) => seen.push(e.detail);
    window.addEventListener(VTT_EVENTS.DAMAGE, listener);
  });
  afterEach(() => window.removeEventListener(VTT_EVENTS.DAMAGE, listener));

  it('damage detail carries the action meta', async () => {
    await applyDamageToTokens(makeMr(), ['t1'], 5, { action_id: 'act-1', actor_token_id: 'tok-a' });
    expect(seen[0].action).toEqual({ action_id: 'act-1', actor_token_id: 'tok-a' });
  });

  it('damage without meta leaves action undefined', async () => {
    await applyDamageToTokens(makeMr(), ['t1'], 5);
    expect(seen[0].action).toBeUndefined();
  });

});

describe('resolveAttack', () => {
  function makeUi({ isGM = true, send = vi.fn().mockResolvedValue(true), initiative } = {}) {
    return {
      state: {
        tokens: new Map([
          ['atk', { name: 'Ireena' }],
          ['tgt', { name: 'Zombie', ac: 13 }],
        ]),
        settings: { systemConfig: { combat: { critThreshold: 20, fumbleThreshold: 1, defenseKey: 'ac' } } },
        isGM: () => isGM,
        initiative,
      },
      diceRoller: { roll: vi.fn() },
      chat: { _send: send },
      _toast: vi.fn(),
      _log: vi.fn(),
    };
  }
  const attackData = { name: 'Sword', attack_bonus: 5, damage: '1d8' };

  function rollHit(ui, { d20 = 12, total = 17, damage = 8 } = {}) {
    ui.diceRoller.roll
      .mockReturnValueOnce({ rolls: [d20], result: total })
      .mockReturnValueOnce({ result: damage });
  }

  it('sends an attack payload with outcome, roll and the token ids', async () => {
    const ui = makeUi();
    rollHit(ui);
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    const [body, extra] = ui.chat._send.mock.calls[0];
    expect(body).toContain('hits **Zombie**');
    expect(extra[VTT_ACTION_FIELD]).toMatchObject({
      v: 1,
      type: ACTION_TYPES.ATTACK,
      actor_token_id: 'atk',
      target_token_id: 'tgt',
      outcome: ATTACK_OUTCOMES.HIT,
      delta: -8,
    });
    expect(extra[VTT_ACTION_FIELD].roll).toEqual({ total: 17 });
    expect(extra[VTT_ACTION_FIELD].action_id).toBeTruthy();
  });

  it('a miss carries the miss outcome and no delta', async () => {
    const ui = makeUi();
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [3], result: 8 });
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    const action = ui.chat._send.mock.calls[0][1][VTT_ACTION_FIELD];
    expect(action.outcome).toBe(ATTACK_OUTCOMES.MISS);
    expect(action).not.toHaveProperty('delta');
  });

  it('a natural 20 is a crit and a natural 1 a fumble', async () => {
    const crit = makeUi();
    rollHit(crit, { d20: 20, total: 25 });
    await resolveAttack(crit, 'atk', 'tgt', attackData, null);
    expect(crit.chat._send.mock.calls[0][1][VTT_ACTION_FIELD].outcome).toBe(ATTACK_OUTCOMES.CRIT);

    const fumble = makeUi();
    fumble.diceRoller.roll.mockReturnValueOnce({ rolls: [1], result: 6 });
    await resolveAttack(fumble, 'atk', 'tgt', attackData, null);
    expect(fumble.chat._send.mock.calls[0][1][VTT_ACTION_FIELD].outcome).toBe(ATTACK_OUTCOMES.FUMBLE);
  });

  it.each([true, false])('never puts the target defense in the room event (isGM=%s)', async (isGM) => {
    const ui = makeUi({ isGM });
    rollHit(ui);
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    const action = ui.chat._send.mock.calls[0][1][VTT_ACTION_FIELD];
    expect(action.roll).toEqual({ total: 17 });
    expect(action.roll).not.toHaveProperty('vs');
  });

  it('still shows the GM the defense in the local result panel', async () => {
    const ui = makeUi({ isGM: true });
    rollHit(ui);
    const container = document.createElement('div');
    await resolveAttack(ui, 'atk', 'tgt', attackData, container);
    expect(container.textContent).toContain('vs AC 13');
  });

  it('adds the combat round and current token while combat is active', async () => {
    const ui = makeUi({
      initiative: { active: true, round: 2, current_index: 0, order: [{ token_id: 'atk' }] },
    });
    rollHit(ui);
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    expect(ui.chat._send.mock.calls[0][1][VTT_ACTION_FIELD]).toMatchObject({ round: 2, turn_token_id: 'atk' });
  });

  it('puts the action_id on the apply button so the damage shares it', async () => {
    const ui = makeUi();
    rollHit(ui);
    const container = document.createElement('div');
    await resolveAttack(ui, 'atk', 'tgt', attackData, container);
    const sent = ui.chat._send.mock.calls[0][1][VTT_ACTION_FIELD].action_id;
    expect(container.querySelector('#apply-damage-btn').dataset.actionId).toBe(sent);
  });

  it('drops the local row when the send succeeded', async () => {
    const ui = makeUi();
    rollHit(ui);
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    expect(combatRows(ui)).toHaveLength(0);
  });

  it('keeps the local row when the send failed', async () => {
    const ui = makeUi({ send: vi.fn().mockResolvedValue(false) });
    rollHit(ui);
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    expect(combatRows(ui)).toHaveLength(1);
  });

  it('puts the attack action on the local row and floats it when nothing was sent', async () => {
    const ui = makeUi({ send: vi.fn().mockResolvedValue(false) });
    ui.mapRenderer = { showActionFloat: vi.fn() };
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [3], result: 8 });
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    const action = combatRows(ui)[0][2].action;
    expect(action).toMatchObject({ type: ACTION_TYPES.ATTACK, actor_token_id: 'atk', target_token_id: 'tgt', outcome: 'miss' });
    expect(action.roll).toMatchObject({ total: 8 });
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledWith(action);
  });

  it('floats nothing locally when the attack was sent', async () => {
    const ui = makeUi();
    ui.mapRenderer = { showActionFloat: vi.fn() };
    rollHit(ui);
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
  });

  it('keeps the local row when no chat is wired', async () => {
    const ui = makeUi();
    ui.chat = null;
    rollHit(ui);
    await resolveAttack(ui, 'atk', 'tgt', attackData, null);
    expect(combatRows(ui)).toHaveLength(1);
  });
});

describe('turn and combat announcements get their ids from the call site', () => {
  it('nextTurn passes the incoming token id to announceTurn', async () => {
    localStorage.clear();
    const ui = {
      _toast: vi.fn(),
      _isMyCombatTurn: () => true,
      chat: { announceTurn: vi.fn(async () => {}) },
      state: {
        isGM: () => true,
        settings: {},
        tokens: new Map([['a', { id: 'a', name: 'A' }], ['b', { id: 'b', name: 'B' }]]),
        initiative: {
          active: true, round: 1, current_index: 0,
          order: [{ token_id: 'a', name: 'A' }, { token_id: 'b', name: 'B' }],
        },
        updateInitiative: vi.fn(async () => {}),
      },
    };
    await nextTurn(ui);
    expect(ui.chat.announceTurn).toHaveBeenCalledWith(1, 'B', 'b');
  });

  it('start-combat announces combat_start', async () => {
    const ui = {
      state: {
        roomMapId: 'm1',
        tokens: new Map([['t1', { id: 't1', name: 'Hero', map_id: 'm1', visible: true, sheet_id: 'c1' }]]),
        characters: new Map([['c1', { attributes: { dex: 10 } }]]),
        npcs: new Map(),
        settings: { systemConfig: { initiative: { mode: 'static', tie_break_stat: 'dex' } } },
        updateInitiative: vi.fn(async () => {}),
      },
      chat: { announceInitiativeOrder: vi.fn(async () => {}), announceCombat: vi.fn(async () => {}) },
      _toast: vi.fn(),
    };
    await rollInitiative(ui, 'static');
    expect(ui.chat.announceCombat.mock.calls[0][1]).toBe(ACTION_TYPES.COMBAT_START);
  });
});

describe('inbound vtt_action', () => {
  let dispatched;
  let listener;
  beforeEach(() => {
    dispatched = [];
    listener = (e) => dispatched.push(e.detail);
    window.addEventListener(VTT_EVENTS.CHAT_MESSAGE, listener);
  });
  afterEach(() => window.removeEventListener(VTT_EVENTS.CHAT_MESSAGE, listener));

  const chat = { clientManager: { userId: ME }, state: {} };
  const payload = (type, extra = {}) => ({ v: 1, type, action_id: `a-${type}`, ...extra });
  const message = (sender, action, extra = {}) => ({
    type: EVENT_TYPES.ROOM_MESSAGE,
    sender,
    event_id: '$e1',
    content: { msgtype: 'm.text', body: 'Zombie takes 8 damage.', [VTT_ACTION_FIELD]: action, ...extra },
  });

  it('puts a valid payload on the chat message detail', async () => {
    const action = payload('damage', { delta: -8 });
    await handleTimelineEvent(chat, message('@gm:hs', action));
    expect(dispatched[0].vttAction).toEqual(action);
  });

  it('an invalid payload dispatches plain chat with vttAction null', async () => {
    await handleTimelineEvent(chat, message('@gm:hs', { v: 1, type: 'explode', action_id: 'x' }));
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].vttAction).toBeNull();
    expect(dispatched[0].body).toBe('Zombie takes 8 damage.');
  });

  it('a message without the field has vttAction null', async () => {
    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.ROOM_MESSAGE, sender: '@gm:hs', content: { msgtype: 'm.text', body: 'hi' },
    });
    expect(dispatched[0].vttAction).toBeNull();
  });

  it.each([ACTION_TYPES.ATTACK, ACTION_TYPES.DAMAGE, ACTION_TYPES.HEAL, ACTION_TYPES.COMBAT_START])(
    'logs this client\'s own live %s echo because no local row exists for it',
    async (type) => {
      await handleTimelineEvent(chat, message(ME, payload(type)));
      expect(dispatched).toHaveLength(1);
    },
  );

  it.each([ACTION_TYPES.ROLL, ACTION_TYPES.TURN, ACTION_TYPES.ROUND])(
    'skips this client\'s own live %s echo because a local row exists for it',
    async (type) => {
      await handleTimelineEvent(chat, { ...message(ME, payload(type)), local_echo: true });
      expect(dispatched).toHaveLength(0);
    },
  );

  it('logs an own live message with an invalid payload as plain chat so the entry is not lost', async () => {
    await handleTimelineEvent(chat, message(ME, { v: 1, type: 'damage', action_id: 'a', delta: 'lots' }));
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].vttAction).toBeNull();
  });

  it('still skips an own live message with no payload', async () => {
    await handleTimelineEvent(chat, { ...message(ME, undefined), local_echo: true });
    expect(dispatched).toHaveLength(0);
  });
});

describe('log entries keep the validated action', () => {
  function makeUi(over = {}) {
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      widgetManager: { userId: ME },
      state: {
        isGM: () => false,
        powerLevels: { users: { '@gm:hs': 100 } },
        widgetManager: { userId: ME },
        tokens: new Map([['t-owned', { id: 't-owned', name: 'Zombie', owner_user_id: ME }]]), roomMembers: [], characters: new Map(),
      },
      mapRenderer: { showSpeechBubble: vi.fn() },
      _findTokenForSender: () => 't-owned',
      ...over,
    };
    ui._log = (kind, html, opts) => log(ui, kind, html, opts);
    return ui;
  }
  const action = { v: 1, type: 'damage', action_id: 'a1', delta: -8 };
  const detail = (extra = {}) => ({
    sender: '@gm:hs', body: 'Zombie takes 8 damage.', msgtype: 'm.text', eventId: '$e1',
    historical: false, vttAction: action, ...extra,
  });

  it('stores the action on a live entry', () => {
    const ui = makeUi();
    logInboundChat(ui, detail());
    expect(ui.activityLog[0].action).toEqual(action);
  });

  it('stores null for plain chat', () => {
    const ui = makeUi();
    logInboundChat(ui, detail({ vttAction: null }));
    expect(ui.activityLog[0].action).toBeNull();
  });

  it('does not pop a speech bubble for an announcement', () => {
    const ui = makeUi();
    logInboundChat(ui, detail());
    expect(ui.mapRenderer.showSpeechBubble).not.toHaveBeenCalled();
  });

  it('still pops a speech bubble for plain chat', () => {
    const ui = makeUi();
    logInboundChat(ui, detail({ vttAction: null }));
    expect(ui.mapRenderer.showSpeechBubble).toHaveBeenCalledOnce();
  });

  it('a synthesised entry has action null', () => {
    const ui = makeUi();
    ui._log(LOG_KINDS.COMBAT, 'x');
    expect(ui.activityLog[0].action).toBeNull();
  });

  it('history backfill validates the payload and keeps it', async () => {
    const event = (id, act) => ({
      type: EVENT_TYPES.ROOM_MESSAGE,
      event_id: id,
      sender: '@gm:hs',
      content: { msgtype: 'm.text', body: id, [VTT_ACTION_FIELD]: act },
    });
    const ui = makeUi({
      _logLoadingHistory: false,
      widgetManager: {
        userId: ME,
        getApi: () => ({
          getMessages: vi.fn().mockResolvedValue({
            chunk: [event('$bad', { v: 1, type: 'explode', action_id: 'x' }), event('$good', action), event('$none', undefined)],
          }),
          hasMoreHistory: true,
        }),
      },
    });
    await loadMoreHistory(ui);
    const byId = Object.fromEntries(ui.activityLog.map((e) => [e.eventId, e.action]));
    expect(byId.$good).toEqual(action);
    expect(byId.$bad).toBeNull();
    expect(byId.$none).toBeNull();
  });
});

describe('no duplicate entry after the echo', () => {
  function makeRoom({ announce = true } = {}) {
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      widgetManager: { userId: ME },
      state: {
        isGM: () => false,
        powerLevels: { users: { [ME]: 100 } },
        roomMembers: [],
        characters: new Map(),
        tokens: new Map([['t1', { id: 't1', name: 'Zombie', type: 'npc', show_hp: true }]]),
        settings: { performance: { enable_chat_announcements: announce } },
        recordDamage: vi.fn(),
      },
      mapRenderer: { showSpeechBubble: vi.fn() },
      _findTokenForSender: () => null,
      _toast: vi.fn(),
    };
    ui._log = (kind, html, opts) => log(ui, kind, html, opts);
    let n = 0;
    // The room echoes every send back to the sender with an event id.
    ui.state.sendRoomEvent = vi.fn(async (type, content) => {
      const event_id = `$echo${++n}`;
      await Promise.resolve();
      chat.handleTimelineEvent({ type, sender: ME, event_id, content });
      return { event_id };
    });
    const chat = new ChatIntegrator({ userId: ME }, ui.state);
    ui.chat = chat;
    const onChat = (e) => logInboundChat(ui, e.detail);
    window.addEventListener(VTT_EVENTS.CHAT_MESSAGE, onChat);
    return { ui, dispose: () => window.removeEventListener(VTT_EVENTS.CHAT_MESSAGE, onChat) };
  }

  const settle = () => new Promise((r) => setTimeout(r, 0));
  const takesDamage = (e) => /takes 8 damage/.test(e.text);

  it('shows the acting client one damage entry, not a local row plus the echo', async () => {
    const { ui, dispose } = makeRoom();
    await handleDamage(ui, {
      detail: { tokenId: 't1', tokenName: 'Zombie', damage: 8, newHp: 14, maxHp: 22 },
    });
    await settle();
    dispose();
    expect(ui.activityLog.filter(takesDamage)).toHaveLength(1);
    expect(ui.activityLog.filter((e) => e.kind === LOG_KINDS.COMBAT)).toHaveLength(0);
    expect(ui.activityLog.find(takesDamage).action).toMatchObject({ type: 'damage', delta: -8 });
  });

  it('shows the acting client one heal entry', async () => {
    const { ui, dispose } = makeRoom();
    await handleHeal(ui, {
      detail: { tokenId: 't1', tokenName: 'Zombie', heal: 4, newHp: 18, maxHp: 22 },
    });
    await settle();
    dispose();
    expect(ui.activityLog.filter((e) => /regains 4 HP/.test(e.text))).toHaveLength(1);
    expect(ui.activityLog.filter((e) => e.kind === LOG_KINDS.COMBAT)).toHaveLength(0);
  });

  it('with announcements off, the action event echo is the one log row', async () => {
    const { ui, dispose } = makeRoom({ announce: false });
    await handleDamage(ui, {
      detail: { tokenId: 't1', tokenName: 'Zombie', damage: 8, newHp: 14, maxHp: 22 },
    });
    await settle();
    dispose();
    expect(ui.state.sendRoomEvent.mock.calls[0][0]).toBe(EVENT_TYPES.ACTION_EVENT);
    expect(ui.activityLog).toHaveLength(1);
    expect(ui.activityLog[0].kind).toBe(LOG_KINDS.CHAT);
    expect(ui.activityLog[0].action).toMatchObject({ type: ACTION_TYPES.DAMAGE, target_token_id: 't1', delta: -8 });
  });

  it('a redelivered echo with the same event id adds nothing', async () => {
    const { ui, dispose } = makeRoom();
    await handleDamage(ui, {
      detail: { tokenId: 't1', tokenName: 'Zombie', damage: 8, newHp: 14, maxHp: 22 },
    });
    await settle();
    const [, content] = ui.state.sendRoomEvent.mock.calls[0];
    await ui.chat.handleTimelineEvent({ type: EVENT_TYPES.ROOM_MESSAGE, sender: ME, event_id: '$echo1', content });
    await settle();
    dispose();
    expect(ui.activityLog.filter(takesDamage)).toHaveLength(1);
  });
});
