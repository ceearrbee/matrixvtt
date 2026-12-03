/**
 * A live action that reaches this client more than STALE_ACTION_MS after the
 * homeserver created it (a reconnect, a long sync gap) still logs, but it
 * does not float over the map or move the spotlight. Age comes from the
 * server's `unsigned.age`, so a skewed client clock cannot suppress floats.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { mapMatrixEvent } from '../client/timeline-router.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { log } from '../ui/log-panel.js';
import { latestActionSignal } from '../state/ui-signals.js';
import {
  STALE_ACTION_MS, VTT_EVENTS, VTT_ACTION_FIELD, EVENT_TYPES, ACTION_TYPES,
} from '../utils/constants.js';

const GM = '@gm:hs';
const NOW = 1_700_000_000_000;
const damage = { v: 1, type: ACTION_TYPES.DAMAGE, action_id: 'd1', target_token_id: 'zombie', delta: -8 };

describe('timeline intake marks a stale live event', () => {
  let dispatched;
  let listener;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    dispatched = [];
    listener = (e) => dispatched.push(e.detail);
    window.addEventListener(VTT_EVENTS.CHAT_MESSAGE, listener);
  });
  afterEach(() => {
    window.removeEventListener(VTT_EVENTS.CHAT_MESSAGE, listener);
    vi.useRealTimers();
  });

  const chat = { clientManager: { userId: '@me:hs' }, state: {} };
  const message = (ts) => ({
    type: EVENT_TYPES.ROOM_MESSAGE,
    sender: GM,
    event_id: '$e1',
    origin_server_ts: ts,
    content: { msgtype: 'm.text', body: 'Zombie takes 8 damage.', [VTT_ACTION_FIELD]: damage },
  });

  it('the limit is 5000 ms', () => {
    expect(STALE_ACTION_MS).toBe(5000);
  });

  it('flags an event older than the limit', async () => {
    await handleTimelineEvent(chat, message(NOW - STALE_ACTION_MS - 1));
    expect(dispatched[0].stale).toBe(true);
  });

  it('does not flag an event exactly at the limit or newer', async () => {
    await handleTimelineEvent(chat, message(NOW - STALE_ACTION_MS));
    await handleTimelineEvent(chat, message(NOW - 100));
    expect(dispatched.map((d) => d.stale)).toEqual([false, false]);
  });

  it('uses unsigned.age over a skewed local clock', async () => {
    const skewed = (age) => ({ ...message(NOW - 60_000), unsigned: { age } });
    await handleTimelineEvent(chat, skewed(200));
    await handleTimelineEvent(chat, skewed(STALE_ACTION_MS));
    await handleTimelineEvent(chat, skewed(STALE_ACTION_MS + 1));
    const fresh = { ...message(NOW), unsigned: { age: 30_000 } };
    await handleTimelineEvent(chat, fresh);
    expect(dispatched.map((d) => d.stale)).toEqual([false, false, true, true]);
  });

  it('falls back to the timestamp when unsigned.age is missing or invalid', async () => {
    await handleTimelineEvent(chat, { ...message(NOW - 60_000), unsigned: {} });
    await handleTimelineEvent(chat, { ...message(NOW - 60_000), unsigned: { age: -5 } });
    await handleTimelineEvent(chat, { ...message(NOW - 100), unsigned: { age: 'old' } });
    expect(dispatched.map((d) => d.stale)).toEqual([true, true, false]);
  });

  it('mapMatrixEvent carries the SDK event unsigned data to intake', () => {
    const sdkEvent = {
      getType: () => EVENT_TYPES.ROOM_MESSAGE, getStateKey: () => undefined,
      getContent: () => ({}), getSender: () => GM, getId: () => '$e1',
      getTs: () => NOW, getRoomId: () => '!r:hs', getUnsigned: () => ({ age: 42 }),
    };
    expect(mapMatrixEvent(sdkEvent).unsigned).toEqual({ age: 42 });
  });

  it('does not flag an event with no timestamp or one ahead of this clock', async () => {
    await handleTimelineEvent(chat, message(undefined));
    await handleTimelineEvent(chat, message(NOW + 60_000));
    expect(dispatched.map((d) => d.stale)).toEqual([false, false]);
  });
});

describe('logInboundChat skips the float and spotlight for a stale event', () => {
  function makeUi() {
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      widgetManager: { userId: '@me:hs' },
      state: {
        isGM: () => false,
        powerLevels: { users: { [GM]: 100 } },
        tokens: new Map(), roomMembers: [], characters: new Map(),
      },
      mapRenderer: { showSpeechBubble: vi.fn(), showActionFloat: vi.fn() },
      _findTokenForSender: () => null,
    };
    ui._log = (kind, html, opts) => log(ui, kind, html, opts);
    return ui;
  }
  const detail = (extra = {}) => ({
    sender: GM, body: 'Zombie takes 8 damage.', msgtype: 'm.text', eventId: '$e1',
    historical: false, stale: false, vttAction: damage, ...extra,
  });

  beforeEach(() => { latestActionSignal.value = null; });

  it('a fresh event floats and sets the spotlight', () => {
    const ui = makeUi();
    logInboundChat(ui, detail());
    expect(ui.mapRenderer.showActionFloat).toHaveBeenCalledWith(damage);
    expect(latestActionSignal.value).not.toBeNull();
  });

  it('a stale event logs with its action but neither floats nor spotlights', () => {
    const ui = makeUi();
    logInboundChat(ui, detail({ stale: true }));
    expect(ui.activityLog).toHaveLength(1);
    expect(ui.activityLog[0].action).toEqual(damage);
    expect(ui.mapRenderer.showActionFloat).not.toHaveBeenCalled();
    expect(latestActionSignal.value).toBeNull();
  });
});
