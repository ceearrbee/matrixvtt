/**
 * Outbound announcements carry a structured `vtt_action` payload next to
 * the plain-text body. Hidden HP stays out of the payload, and the helpers
 * report whether the event was actually sent.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  postDiceRollToChat,
  announceDamage,
  announceHeal,
  announceCombat,
  announceTurn,
  announceMapChange,
  announceInitiativeOrder,
  announceMessage,
} from '../chat/announcements.js';
import { ChatIntegrator } from '../chat-integrator.js';
import { buildVttAction, combatContext } from '../chat/vtt-action.js';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { ACTION_TYPES, VTT_ACTION_FIELD, VTT_ACTION_VERSION } from '../utils/constants.js';

// A real ChatIntegrator over a fake room client, so the tests read what the
// room would receive instead of the arguments of a private method.
function makeChat({ settings = {}, announcements = {}, initiative } = {}) {
  const state = {
    settings,
    initiative,
    widgetManager: { userId: '@gm:hs' },
    powerLevels: { users: { '@gm:hs': 100 } },
    sendRoomEvent: vi.fn().mockResolvedValue({ event_id: '$e' }),
    sendGmRoomEvent: vi.fn().mockResolvedValue({ event_id: '$g' }),
  };
  const chat = new ChatIntegrator({ userId: '@gm:hs' }, state);
  chat.announcements = { damage: true, combat: true, mapChanges: true, ...announcements };
  return chat;
}

/** Content of the nth m.room.message the room received. */
function sentContent(chat, call = 0) {
  return chat.state.sendRoomEvent.mock.calls[call][1];
}

const activeInit = {
  active: true,
  round: 3,
  current_index: 1,
  order: [{ token_id: 'tok-a' }, { token_id: 'tok-b' }],
};

function actionOf(chat, call = 0) {
  return sentContent(chat, call)[VTT_ACTION_FIELD];
}

describe('buildVttAction', () => {
  it('stamps the version and a fresh action_id', () => {
    const a = buildVttAction(ACTION_TYPES.TURN);
    const b = buildVttAction(ACTION_TYPES.TURN);
    expect(a.v).toBe(VTT_ACTION_VERSION);
    expect(a.type).toBe('turn');
    expect(a.action_id).toBeTruthy();
    expect(a.action_id).not.toBe(b.action_id);
  });

  it('keeps a supplied action_id and drops undefined and null fields', () => {
    const a = buildVttAction(ACTION_TYPES.DAMAGE, {
      action_id: 'fixed', delta: -3, hp: undefined, actor_token_id: null,
    });
    expect(a).toEqual({ v: 1, type: 'damage', action_id: 'fixed', delta: -3 });
  });

  it('produces payloads the inbound schema accepts', () => {
    const a = buildVttAction(ACTION_TYPES.HEAL, { delta: 4, hp: { after: 9, max: 10 }, round: 1 });
    expect(parseVttAction(a)).toEqual(a);
  });
});

describe('combatContext', () => {
  it('reads the round and the current token while combat is active', () => {
    expect(combatContext({ initiative: activeInit })).toEqual({ round: 3, turn_token_id: 'tok-b' });
  });

  it('is empty when combat is not active or state has no initiative', () => {
    expect(combatContext({ initiative: { ...activeInit, active: false } })).toEqual({});
    expect(combatContext({})).toEqual({});
    expect(combatContext(undefined)).toEqual({});
  });
});

describe('announceDamage / announceHeal carry vtt_action', () => {
  it('damage carries a signed delta, hp, token ids and the combat context', async () => {
    const chat = makeChat({ initiative: activeInit });
    await announceDamage(chat, 'Zombie', 8, 14, 22, {
      showHp: true,
      action: { action_id: 'act-9', actor_token_id: 'tok-a', target_token_id: 'tok-z' },
    });
    expect(chat.state.sendRoomEvent).toHaveBeenCalledOnce();
    expect(sentContent(chat).body).toContain('takes 8 damage (14/22 HP)');
    expect(actionOf(chat)).toEqual({
      v: 1, type: 'damage', action_id: 'act-9',
      round: 3, turn_token_id: 'tok-b',
      actor_token_id: 'tok-a', target_token_id: 'tok-z',
      delta: -8, hp: { after: 14, max: 22 },
    });
  });

  it('heal carries a positive delta', async () => {
    const chat = makeChat();
    await announceHeal(chat, 'Aria', 5, 12, 20, { showHp: true, action: { target_token_id: 'tok-a' } });
    const action = actionOf(chat);
    expect(action.type).toBe('heal');
    expect(action.delta).toBe(5);
    expect(action.hp).toEqual({ after: 12, max: 20 });
    expect(action.action_id).toBeTruthy();
  });

  it('omits hp when the target HP is hidden, matching the body text', async () => {
    const chat = makeChat();
    await announceDamage(chat, 'Goblin', 5, null, null, { showHp: false, action: { target_token_id: 'g' } });
    expect(sentContent(chat).body).not.toMatch(/HP\)/);
    const action = actionOf(chat);
    expect(action).not.toHaveProperty('hp');
    expect(action.delta).toBe(-5);
  });

  it('omits hp when showHp is false even if numbers are passed', async () => {
    const chat = makeChat();
    await announceHeal(chat, 'Goblin', 3, 5, 7, { showHp: false });
    expect(actionOf(chat)).not.toHaveProperty('hp');
  });

  it('gives each unlinked event its own action_id', async () => {
    const chat = makeChat();
    await announceDamage(chat, 'A', 1, 1, 2);
    await announceDamage(chat, 'A', 1, 1, 2);
    expect(actionOf(chat, 0).action_id).not.toBe(actionOf(chat, 1).action_id);
  });

  it('an attack and its damage share one action_id when the caller passes it', async () => {
    const chat = makeChat();
    await announceDamage(chat, 'Zombie', 8, 14, 22, { action: { action_id: 'shared' } });
    expect(actionOf(chat).action_id).toBe('shared');
  });
});

describe('announceTurn, announceCombat and dice rolls carry vtt_action', () => {
  it('turn carries the round and the incoming token', async () => {
    const chat = makeChat();
    await announceTurn(chat, 2, 'Aria', 'tok-a');
    expect(sentContent(chat).body).toBe("**Round 2.** Aria's turn.");
    expect(actionOf(chat)).toMatchObject({ type: 'turn', round: 2, turn_token_id: 'tok-a' });
  });

  it('turn without a token id still sends a valid payload', async () => {
    const chat = makeChat();
    await announceTurn(chat, 2, 'Aria');
    const action = actionOf(chat);
    expect(action).not.toHaveProperty('turn_token_id');
    expect(parseVttAction(action)).not.toBeNull();
  });

  it('combat start and end carry their own types', async () => {
    const chat = makeChat();
    await announceCombat(chat, 'Combat started.', ACTION_TYPES.COMBAT_START);
    await announceCombat(chat, 'Combat ended.', ACTION_TYPES.COMBAT_END);
    expect(actionOf(chat, 0).type).toBe('combat_start');
    expect(actionOf(chat, 1).type).toBe('combat_end');
  });

  it('announceCombat without a type sends the body with no payload', async () => {
    const chat = makeChat();
    await announceCombat(chat, 'Something happens.');
    const content = sentContent(chat);
    expect(content.body).toBe('Something happens.');
    expect(content).not.toHaveProperty(VTT_ACTION_FIELD);
  });

  it('a roll carries its total', async () => {
    const chat = makeChat();
    await postDiceRollToChat(chat, { expression: '1d20', results: [12], modifiers: 3, total: 15, label: null });
    expect(actionOf(chat)).toMatchObject({ type: 'roll', roll: { total: 15 } });
  });

  it('a GM who rolls for a character of a player is named as the one who rolled', async () => {
    const chat = makeChat();
    const sora = { id: 's', name: 'Sora', type: 'pc', claimed_by_user_id: '@pat:hs' };
    chat.state.characters = new Map([['s', sora]]);
    chat.state.getCurrentCharacter = () => sora;
    chat.state.isGM = () => true;
    const roll = { expression: '1d20', results: [12], modifiers: 0, total: 12 };
    await postDiceRollToChat(chat, roll);
    chat.state.getCurrentCharacter = () => null;
    await postDiceRollToChat(chat, { ...roll, characterId: 's' });
    chat.state.isGM = () => false;
    await postDiceRollToChat(chat, { ...roll, characterId: 's' });
    expect(sentContent(chat, 0).body).toContain('GM rolled 1d20 for Sora: **12**');
    expect(sentContent(chat, 1).body).toContain('GM rolled 1d20 for Sora: **12**');
    expect(sentContent(chat, 2).body).toContain('Sora rolled 1d20: **12**');
  });

  it('a roll names the selected token as its actor', async () => {
    const chat = makeChat();
    chat.state.tokens = new Map([['tok-a', { name: 'Aria' }]]);
    chat.state.selectedToken = 'tok-a';
    await postDiceRollToChat(chat, { expression: '1d20', results: [12], modifiers: 3, total: 15, label: null });
    expect(actionOf(chat).actor_token_id).toBe('tok-a');
  });

  it('a roll with no selected token, or one that is gone, names no actor', async () => {
    const chat = makeChat();
    chat.state.tokens = new Map();
    chat.state.selectedToken = 'tok-gone';
    await postDiceRollToChat(chat, { expression: '1d20', results: [12], modifiers: 3, total: 15, label: null });
    expect(actionOf(chat)).not.toHaveProperty('actor_token_id');
  });

  it('a hidden roll keeps vtt_visibility next to the payload', async () => {
    const chat = makeChat();
    await postDiceRollToChat(chat, { expression: '1d20', results: [5], modifiers: 0, total: 5, label: null, visibility: 'hidden' });
    const content = sentContent(chat);
    expect(content.vtt_visibility).toBe('gm');
    expect(content[VTT_ACTION_FIELD].type).toBe('roll');
  });

  it('a private-room roll carries the payload to the GM room', async () => {
    const chat = makeChat();
    await postDiceRollToChat(chat, { expression: '1d20', results: [5], modifiers: 0, total: 5, label: null, visibility: 'gm-room' });
    const content = chat.state.sendGmRoomEvent.mock.calls[0][1];
    expect(content.vtt_gm_room).toBe(true);
    expect(content[VTT_ACTION_FIELD].type).toBe('roll');
    expect(chat.state.sendRoomEvent).not.toHaveBeenCalled();
  });
});

describe('announcement helpers report whether the event was sent', () => {
  it('return true when the send succeeds', async () => {
    const chat = makeChat();
    expect(await announceDamage(chat, 'A', 1, 1, 2)).toBe(true);
    expect(await announceHeal(chat, 'A', 1, 1, 2)).toBe(true);
    expect(await announceTurn(chat, 1, 'A')).toBe(true);
    expect(await announceCombat(chat, 'x', ACTION_TYPES.COMBAT_END)).toBe(true);
  });

  it('return false when the send fails', async () => {
    const chat = makeChat();
    expectConsoleError('[ErrorNotification] [network] Chat send failed: offline');
    expectConsoleError('[ErrorNotification] Original error: Error: offline');
    chat.state.sendRoomEvent.mockRejectedValue(new Error('offline'));
    expect(await announceDamage(chat, 'A', 1, 1, 2)).toBe(false);
  });
});

describe('map, initiative and plain announcements share the same contract', () => {
  const order = [{ token_id: 't1', name: 'Aria', initiative: 15 }];

  it('return true when the send succeeds', async () => {
    const chat = makeChat();
    expect(await announceMapChange(chat, 'Crypt')).toBe(true);
    expect(await announceInitiativeOrder(chat, order)).toBe(true);
    expect(await announceMessage(chat, 'hello')).toBe(true);
    expect(sentContent(chat, 0).body).toBe('The GM opened the map **Crypt**.');
  });

  it('return false and send nothing when announcements are off', async () => {
    const chat = makeChat({ settings: { performance: { enable_chat_announcements: false } } });
    expect(await announceMapChange(chat, 'Crypt')).toBe(false);
    expect(await announceInitiativeOrder(chat, order)).toBe(false);
    expect(await announceMessage(chat, 'hello')).toBe(false);
    expect(chat.state.sendRoomEvent).not.toHaveBeenCalled();
  });

  it('return false when the per-kind toggle is off', async () => {
    const chat = makeChat({ announcements: { mapChanges: false, combat: false } });
    expect(await announceMapChange(chat, 'Crypt')).toBe(false);
    expect(await announceInitiativeOrder(chat, order)).toBe(false);
    expect(chat.state.sendRoomEvent).not.toHaveBeenCalled();
  });

  it('return false for an initiative list that is not an array or has no visible entry', async () => {
    const chat = makeChat();
    chat.state.tokens = new Map([['t1', { visible: false }]]);
    expect(await announceInitiativeOrder(chat, null)).toBe(false);
    expect(await announceInitiativeOrder(chat, order)).toBe(false);
    expect(chat.state.sendRoomEvent).not.toHaveBeenCalled();
  });

  it('return false when the send fails', async () => {
    const chat = makeChat();
    expectConsoleError('[ErrorNotification] [network] Chat send failed: offline');
    expectConsoleError('[ErrorNotification] Original error: Error: offline');
    chat.state.sendRoomEvent.mockRejectedValue(new Error('offline'));
    expect(await announceMapChange(chat, 'Crypt')).toBe(false);
  });
});

describe('ChatIntegrator._send', () => {
  function makeIntegrator(sendRoomEvent) {
    return new ChatIntegrator({ userId: '@gm:hs' }, { settings: {}, sendRoomEvent });
  }

  it('puts vtt_action into the event content next to the body', async () => {
    const sendRoomEvent = vi.fn().mockResolvedValue({ event_id: '$e' });
    const chat = makeIntegrator(sendRoomEvent);
    await chat.announceDamage('Zombie', 8, 14, 22, { showHp: true });
    const [, content] = sendRoomEvent.mock.calls[0];
    expect(content.msgtype).toBe('m.text');
    expect(content.body).toContain('takes 8 damage');
    expect(parseVttAction(content[VTT_ACTION_FIELD])).toMatchObject({ type: 'damage', delta: -8 });
  });

  it('returns true on success and false when the room send throws', async () => {
    const ok = makeIntegrator(vi.fn().mockResolvedValue({}));
    expect(await ok._send('hi')).toBe(true);
    expectConsoleError('[ErrorNotification] [network] Chat send failed: offline');
    expectConsoleError('[ErrorNotification] Original error: Error: offline');
    const bad = makeIntegrator(vi.fn().mockRejectedValue(new Error('offline')));
    expect(await bad._send('hi')).toBe(false);
  });
});
