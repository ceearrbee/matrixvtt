/**
 * With chat announcements off, combat actions still reach the room as a
 * com.vtt.action event. Other clients render the card and float; Element
 * shows no chat line because it ignores the custom type.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  announceDamage,
  announceHeal,
  announceCombat,
  announceTurn,
  announceMapChange,
} from '../chat/announcements.js';
import { ChatIntegrator } from '../chat-integrator.js';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { isChatLogEvent } from '../ui/log-panel.js';
import { buildCapabilities } from '../widget/capabilities.js';
import { createWidgetReadAdapter } from '../widget/widgetReadAdapter.js';
import { buildVttAction } from '../chat/vtt-action.js';
import { ACTION_TYPES, EVENT_TYPES, VTT_ACTION_FIELD, VTT_EVENTS } from '../utils/constants.js';

function makeChat({ settings = {}, announcements = {} } = {}) {
  const state = {
    settings,
    sendRoomEvent: vi.fn().mockResolvedValue({ event_id: '$e' }),
  };
  const chat = new ChatIntegrator({ userId: '@gm:hs' }, state);
  chat.announcements = { damage: true, combat: true, mapChanges: true, ...announcements };
  return chat;
}

const roomOff = { settings: { performance: { enable_chat_announcements: false } } };

function sentTypes(chat) {
  return chat.state.sendRoomEvent.mock.calls.map((c) => c[0]);
}

describe('announcements with chat text off', () => {
  it('send damage, heal, turn and combat actions as action events', async () => {
    const chat = makeChat(roomOff);
    expect(await announceDamage(chat, 'A', 1, 1, 2)).toBe(true);
    expect(await announceHeal(chat, 'A', 1, 1, 2)).toBe(true);
    expect(await announceTurn(chat, 1, 'A')).toBe(true);
    expect(await announceCombat(chat, 'x', ACTION_TYPES.COMBAT_END)).toBe(true);
    expect(sentTypes(chat)).toEqual(Array(4).fill(EVENT_TYPES.ACTION_EVENT));
    const content = chat.state.sendRoomEvent.mock.calls[0][1];
    expect(content.body).toContain('takes 1 damage');
    expect(content[VTT_ACTION_FIELD].type).toBe(ACTION_TYPES.DAMAGE);
  });

  it('follow the per-kind toggle the same way', async () => {
    const chat = makeChat({ announcements: { damage: false } });
    await announceDamage(chat, 'A', 1, 1, 2);
    expect(sentTypes(chat)).toEqual([EVENT_TYPES.ACTION_EVENT]);
  });

  it('send nothing for announcements that carry no action', async () => {
    const chat = makeChat(roomOff);
    expect(await announceCombat(chat, 'x')).toBe(false);
    expect(await announceMapChange(chat, 'Crypt')).toBe(false);
    expect(chat.state.sendRoomEvent).not.toHaveBeenCalled();
  });

  it('keep m.room.message when announcements are on', async () => {
    const chat = makeChat();
    await announceDamage(chat, 'A', 1, 1, 2);
    expect(sentTypes(chat)).toEqual([EVENT_TYPES.ROOM_MESSAGE]);
  });
});

describe('inbound action events', () => {
  let listener;
  beforeEach(() => {
    listener = vi.fn();
    window.addEventListener(VTT_EVENTS.CHAT_MESSAGE, listener);
  });
  afterEach(() => window.removeEventListener(VTT_EVENTS.CHAT_MESSAGE, listener));

  const chat = { clientManager: { userId: '@me:hs' }, state: { tokens: new Map() } };

  it('reach the log as a chat message with the action', async () => {
    const action = buildVttAction(ACTION_TYPES.DAMAGE, { delta: -3 });
    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.ACTION_EVENT,
      sender: '@gm:hs',
      event_id: '$q',
      content: { body: 'A takes 3 damage.', [VTT_ACTION_FIELD]: action },
    });
    expect(listener).toHaveBeenCalledTimes(1);
    const detail = listener.mock.calls[0][0].detail;
    expect(detail.body).toBe('A takes 3 damage.');
    expect(detail.msgtype).toBe('m.text');
    expect(detail.vttAction.type).toBe(ACTION_TYPES.DAMAGE);
  });

  it('drop an action event without a valid action', async () => {
    await handleTimelineEvent(chat, {
      type: EVENT_TYPES.ACTION_EVENT,
      sender: '@gm:hs',
      event_id: '$bad',
      content: { body: 'hello' },
    });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('action event plumbing', () => {
  it('the log history filter accepts action events', () => {
    expect(isChatLogEvent({ type: EVENT_TYPES.ACTION_EVENT, content: { body: 'x' } })).toBe(true);
    expect(isChatLogEvent({ type: EVENT_TYPES.ROOM_MESSAGE, content: { msgtype: 'm.text' } })).toBe(true);
    expect(isChatLogEvent({ type: EVENT_TYPES.ROOM_MESSAGE, content: { msgtype: 'm.image' } })).toBe(false);
  });

  it('the widget asks to send and receive action events', () => {
    const caps = buildCapabilities();
    expect(caps).toContain(`org.matrix.msc2762.send.event:${EVENT_TYPES.ACTION_EVENT}`);
    expect(caps).toContain(`org.matrix.msc2762.receive.event:${EVENT_TYPES.ACTION_EVENT}`);
  });

  it('widget history merges chat and action events in time order', async () => {
    const receiveRoomEvents = vi.fn(async (type) => (type === EVENT_TYPES.ACTION_EVENT
      ? [{ event_id: '$b', type, content: {}, origin_server_ts: 2 }]
      : [
        { event_id: '$a', type, content: {}, origin_server_ts: 1 },
        { event_id: '$c', type, content: {}, origin_server_ts: 3 },
      ]));
    const adapter = createWidgetReadAdapter({ receiveRoomEvents });
    const { chunk } = await adapter.getMessages(100);
    expect(chunk.map((e) => e.event_id)).toEqual(['$a', '$b', '$c']);
  });
});
