/**
 * Any room member can put a vtt_action on a message. The log and the map
 * act on it only when the sender could have caused that result: the GM, or
 * the owner of the token it names.
 */
import { describe, it, expect, vi } from 'vitest';
import { trustVttAction } from '../chat/vtt-action-trust.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { loadMoreHistory, log } from '../ui/log-panel.js';
import { mergeActionCards } from '../ui/log-action-cards.js';
import { ACTION_TYPES, EVENT_TYPES, VTT_ACTION_FIELD } from '../utils/constants.js';

const GM = '@gm:hs';
const PLAYER = '@pat:hs';
const OTHER = '@sam:hs';

const state = {
  powerLevels: { users: { [GM]: 100 }, users_default: 0 },
  isGM: () => false,
  characters: new Map(),
  tokens: new Map([
    ['pat-pc', { name: 'Pat', owner_user_id: PLAYER }],
    ['sam-pc', { name: 'Sam', owner_user_id: OTHER }],
    ['zombie', { name: 'Zombie' }],
  ]),
};

const act = (type, extra = {}) => ({ v: 1, type, action_id: `a-${type}`, ...extra });

describe('trustVttAction', () => {
  it('passes null through', () => {
    expect(trustVttAction(state, PLAYER, null)).toBeNull();
  });

  it('trusts the GM for every type, with or without tokens', () => {
    const forged = act(ACTION_TYPES.DAMAGE, { actor_token_id: 'sam-pc', target_token_id: 'zombie', delta: -9 });
    expect(trustVttAction(state, GM, forged)).toBe(forged);
    const turn = act(ACTION_TYPES.TURN, { turn_token_id: 'zombie' });
    expect(trustVttAction(state, GM, turn)).toBe(turn);
  });

  it.each([ACTION_TYPES.ATTACK, ACTION_TYPES.DAMAGE, ACTION_TYPES.HEAL])(
    'trusts a player for %s when they own the actor token',
    (type) => {
      const action = act(type, { actor_token_id: 'pat-pc', target_token_id: 'zombie', delta: -3 });
      expect(trustVttAction(state, PLAYER, action)).toBe(action);
    },
  );

  it.each([ACTION_TYPES.ATTACK, ACTION_TYPES.DAMAGE, ACTION_TYPES.HEAL])(
    'drops %s from a player who does not own the actor token',
    (type) => {
      const action = act(type, { actor_token_id: 'sam-pc', target_token_id: 'zombie', delta: -3 });
      expect(trustVttAction(state, PLAYER, action)).toBeNull();
    },
  );

  it('drops an attack from a player with no actor token', () => {
    expect(trustVttAction(state, PLAYER, act(ACTION_TYPES.ATTACK, { target_token_id: 'zombie' }))).toBeNull();
  });

  it('trusts heal on a token the sender owns when no actor is named', () => {
    const heal = act(ACTION_TYPES.HEAL, { target_token_id: 'pat-pc', delta: 4 });
    expect(trustVttAction(state, PLAYER, heal)).toBe(heal);
  });

  it('drops damage with no actor on a token the sender does not own', () => {
    const damage = act(ACTION_TYPES.DAMAGE, { target_token_id: 'sam-pc', delta: -4 });
    expect(trustVttAction(state, PLAYER, damage)).toBeNull();
  });

  it('trusts a roll that names no token or the sender token', () => {
    const bare = act(ACTION_TYPES.ROLL, { roll: { total: 12 } });
    const own = act(ACTION_TYPES.ROLL, { roll: { total: 12 }, actor_token_id: 'pat-pc' });
    expect(trustVttAction(state, PLAYER, bare)).toBe(bare);
    expect(trustVttAction(state, PLAYER, own)).toBe(own);
  });

  it('drops a roll that names a token the sender does not own', () => {
    const roll = act(ACTION_TYPES.ROLL, { roll: { total: 12 }, actor_token_id: 'sam-pc' });
    expect(trustVttAction(state, PLAYER, roll)).toBeNull();
  });

  it('trusts a roll that names only a target token, since it changes nothing', () => {
    const roll = act(ACTION_TYPES.ROLL, { roll: { total: 12 }, target_token_id: 'sam-pc' });
    expect(trustVttAction(state, PLAYER, roll)).toBe(roll);
  });

  it.each([null, undefined, ''])('drops every action from a missing sender (%s)', (sender) => {
    const openRoom = { ...state, powerLevels: { users: {}, users_default: 100 } };
    const roll = act(ACTION_TYPES.ROLL, { roll: { total: 12 } });
    const turn = act(ACTION_TYPES.TURN, { turn_token_id: 'zombie' });
    expect(trustVttAction(openRoom, sender, roll)).toBeNull();
    expect(trustVttAction(openRoom, sender, turn)).toBeNull();
  });

  it('ignores the hp a player sends, so a forged 0 HP never reaches the card', () => {
    const forged = act(ACTION_TYPES.DAMAGE, {
      actor_token_id: 'pat-pc', target_token_id: 'zombie', delta: -1, hp: { after: 0, max: 40 },
    });
    const trusted = trustVttAction(state, PLAYER, forged);
    expect(trusted).not.toBeNull();
    expect(trusted.hp).toBeUndefined();
    expect(trusted).toMatchObject({ delta: -1, target_token_id: 'zombie' });
    expect(forged.hp).toEqual({ after: 0, max: 40 });
  });

  it('keeps the hp the GM sends', () => {
    const damage = act(ACTION_TYPES.DAMAGE, { target_token_id: 'zombie', delta: -9, hp: { after: 3, max: 40 } });
    expect(trustVttAction(state, GM, damage).hp).toEqual({ after: 3, max: 40 });
  });

  it('trusts a player turn announcement but drops one that names an actor or target', () => {
    const turn = act(ACTION_TYPES.TURN, { round: 2, turn_token_id: 'sam-pc' });
    expect(trustVttAction(state, PLAYER, turn)).toBe(turn);
    expect(trustVttAction(state, PLAYER, { ...turn, target_token_id: 'zombie' })).toBeNull();
  });

  it('trusts the claimed owner of a character token', () => {
    const claimed = {
      ...state,
      tokens: new Map([['pc', { name: 'Ari', sheet_id: 'c1' }]]),
      characters: new Map([['c1', { claimed_by_user_id: PLAYER }]]),
    };
    const attack = act(ACTION_TYPES.ATTACK, { actor_token_id: 'pc', target_token_id: 'x' });
    expect(trustVttAction(claimed, PLAYER, attack)).toBe(attack);
  });

  it('trusts nobody as GM before the power levels arrive', () => {
    const early = { ...state, powerLevels: null };
    const damage = act(ACTION_TYPES.DAMAGE, { actor_token_id: 'sam-pc', delta: -1 });
    expect(trustVttAction(early, GM, damage)).toBeNull();
  });
});

describe('logInboundChat drops an untrusted action', () => {
  function makeUi() {
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      widgetManager: { userId: GM },
      state: { ...state, isGM: () => true, roomMembers: [] },
      mapRenderer: { showSpeechBubble: vi.fn(), showActionFloat: vi.fn() },
      _findTokenForSender: () => null,
    };
    ui._log = (kind, html, opts) => log(ui, kind, html, opts);
    return ui;
  }
  const detail = (sender, vttAction, extra = {}) => ({
    sender, body: 'Zombie takes 99 damage.', msgtype: 'm.text', eventId: `$${sender}`,
    historical: false, vttAction, ...extra,
  });
  const forged = act(ACTION_TYPES.DAMAGE, { actor_token_id: 'sam-pc', target_token_id: 'zombie', delta: -99 });

  it('logs the text as plain chat with no action and no float', () => {
    const ui = makeUi();
    logInboundChat(ui, detail(PLAYER, forged));
    expect(ui.activityLog).toHaveLength(1);
    expect(ui.activityLog[0].action).toBeNull();
    expect(ui.activityLog[0].text).toContain('takes 99 damage');
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
  });

  it('keeps the action and floats it for the GM', () => {
    const ui = makeUi();
    logInboundChat(ui, detail(GM, forged));
    expect(ui.activityLog[0].action).toEqual(forged);
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledWith(forged);
  });

  it('keeps and floats an attack from the owner of the actor token', () => {
    const ui = makeUi();
    const miss = act(ACTION_TYPES.ATTACK, { actor_token_id: 'pat-pc', target_token_id: 'zombie', outcome: 'miss' });
    logInboundChat(ui, detail(PLAYER, miss));
    expect(ui.activityLog[0].action).toEqual(miss);
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledWith(miss);
  });
});

describe('history backfill drops an untrusted action', () => {
  it('keeps the GM action and nulls the forged one', async () => {
    const event = (id, sender, action) => ({
      type: EVENT_TYPES.ROOM_MESSAGE, event_id: id, sender,
      content: { msgtype: 'm.text', body: id, [VTT_ACTION_FIELD]: action },
    });
    const damage = act(ACTION_TYPES.DAMAGE, { actor_token_id: 'sam-pc', target_token_id: 'zombie', delta: -5 });
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      _logLoadingHistory: false,
      widgetManager: {
        userId: GM,
        getApi: () => ({
          getMessages: vi.fn().mockResolvedValue({
            chunk: [event('$gm', GM, damage), event('$pat', PLAYER, damage)],
          }),
          hasMoreHistory: true,
        }),
      },
      state: { ...state, roomMembers: [] },
    };
    await loadMoreHistory(ui);
    const byId = Object.fromEntries(ui.activityLog.map((e) => [e.eventId, e.action]));
    expect(byId.$gm).toEqual(damage);
    expect(byId.$pat).toBeNull();
  });
});

describe('mergeActionCards merges only entries from the first sender', () => {
  const item = (id, sender, action) => ({
    kind: 'action', entry: { kind: 'chat', eventId: `$${id}`, sender, text: id, html: id, ts: '10:00', action },
  });
  const attack = act(ACTION_TYPES.ATTACK, {
    action_id: 'x1', actor_token_id: 'pat-pc', target_token_id: 'zombie', outcome: 'hit', delta: -4,
  });
  const damage = (extra = {}) => act(ACTION_TYPES.DAMAGE, {
    action_id: 'x1', actor_token_id: 'pat-pc', target_token_id: 'zombie', delta: -4, ...extra,
  });

  it('merges a later entry from the same sender', () => {
    const out = mergeActionCards([item('dmg', PLAYER, damage()), item('atk', PLAYER, attack)]);
    expect(out).toHaveLength(1);
    expect(out[0].entries).toHaveLength(2);
  });

  it('leaves a same-id entry from another sender out of the card', () => {
    const hijack = item('evil', OTHER, damage({ delta: -99 }));
    const out = mergeActionCards([hijack, item('atk', PLAYER, attack)]);
    expect(out).toHaveLength(2);
    const card = out.find((i) => i.kind === 'card');
    expect(card.delta).toBe(-4);
    expect(card.entries.map((e) => e.text)).toEqual(['atk']);
    expect(out.find((i) => i.kind === 'action')).toBe(hijack);
  });

  it('keeps the card where its oldest entry sat when a hijack lands between', () => {
    const out = mergeActionCards([
      item('dmg', PLAYER, damage()),
      item('evil', OTHER, damage({ delta: -99 })),
      item('atk', PLAYER, attack),
    ]);
    expect(out.map((i) => i.kind)).toEqual(['action', 'card']);
    expect(out[1].entries.map((e) => e.text)).toEqual(['atk', 'dmg']);
  });

  it('leaves a GM entry with the same id out of a card a player started', () => {
    const gmDamage = item('gm', GM, damage({ delta: -30 }));
    const out = mergeActionCards([gmDamage, item('atk', PLAYER, attack)]);
    const card = out.find((i) => i.kind === 'card');
    expect(card.entries.map((e) => e.text)).toEqual(['atk']);
    expect(card.delta).toBe(-4);
    expect(out.find((i) => i.kind === 'action')).toBe(gmDamage);
  });

  it('merges local entries that carry no sender', () => {
    const out = mergeActionCards([item('dmg', null, damage()), item('atk', null, attack)]);
    expect(out).toHaveLength(1);
    expect(out[0].entries).toHaveLength(2);
  });
});
