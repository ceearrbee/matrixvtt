/**
 * timeline-intake - own historical messages must NOT be filtered out.
 *
 * `_handleRoomMessage` originally skipped the CHAT_MESSAGE dispatch
 * whenever `sender === myUserId`, on the assumption that the local
 * echo on send already showed the user their own message. That's
 * true for LIVE outgoing messages, but on a page reload the live
 * echo is gone - the room's historical timeline replays the user's
 * own scenes/messages with `_historical: true`. Filtering them out
 * meant a GM's own scene-root events never reached the activityLog,
 * so the IconRail ScenesDrawer stayed empty.
 *
 * Fix: only skip own messages when they're LIVE (not historical).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VTT_EVENTS, VTT_ACTION_FIELD, ACTION_TYPES } from '../utils/constants.js';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { mapMatrixEvent } from '../client/timeline-router.js';

function makeChat(myUserId) {
  return /** @type {any} */ ({
    clientManager: { userId: myUserId },
    state: { recordDamage: vi.fn() },
  });
}

let dispatched;
let listener;

beforeEach(() => {
  dispatched = [];
  listener = (e) => dispatched.push(e.detail);
  window.addEventListener(VTT_EVENTS.CHAT_MESSAGE, listener);
});
afterEach(() => {
  window.removeEventListener(VTT_EVENTS.CHAT_MESSAGE, listener);
});

describe('handleTimelineEvent - own historical messages', () => {
  it('dispatches CHAT_MESSAGE for own scene-root posted in a previous session', async () => {
    const chat = makeChat('@gm:m');
    await handleTimelineEvent(chat, {
      type: 'm.room.message',
      sender: '@gm:m',
      event_id: '$scene1',
      content: {
        msgtype: 'm.text',
        body: '🎬 Session 3 - Smoke on the Horizon\n\nThe party stacks…',
        'com.vtt.scene_root': true,
        'com.vtt.scene_title': 'Session 3 - Smoke on the Horizon',
      },
      _historical: true,
    });
    expect(dispatched.length).toBe(1);
    expect(dispatched[0].isSceneRoot).toBe(true);
    expect(dispatched[0].sceneTitle).toBe('Session 3 - Smoke on the Horizon');
    expect(dispatched[0].historical).toBe(true);
  });

  it('still skips own LIVE messages (the original double-log guard)', async () => {
    const chat = makeChat('@gm:m');
    await handleTimelineEvent(chat, {
      type: 'm.room.message',
      sender: '@gm:m',
      event_id: '$live1',
      content: { msgtype: 'm.text', body: 'hello' },
      _historical: false,
      local_echo: true,
    });
    expect(dispatched.length).toBe(0);
  });

  it('shows an own LIVE message this tab holds no local echo for (sent from another tab)', async () => {
    const chat = makeChat('@gm:m');
    await handleTimelineEvent(chat, {
      type: 'm.room.message',
      sender: '@gm:m',
      event_id: '$other-tab',
      content: { msgtype: 'm.text', body: 'typed in the other tab' },
      _historical: false,
      local_echo: false,
    });
    expect(dispatched.map((d) => d.body)).toEqual(['typed in the other tab']);
  });

  it('shows an own LIVE roll sent from another tab, and skips it where it was rolled', async () => {
    const chat = makeChat('@gm:m');
    const roll = {
      type: 'm.room.message',
      sender: '@gm:m',
      event_id: '$roll',
      content: {
        msgtype: 'm.text',
        body: 'rolled 1d20: 14',
        [VTT_ACTION_FIELD]: { v: 1, type: ACTION_TYPES.ROLL, action_id: 'r1', formula: '1d20', total: 14 },
      },
      _historical: false,
    };
    await handleTimelineEvent(chat, { ...roll, local_echo: true });
    expect(dispatched.length).toBe(0);
    await handleTimelineEvent(chat, { ...roll, local_echo: false });
    expect(dispatched.length).toBe(1);
  });

  it('mapMatrixEvent marks an SDK event still awaiting its server echo as a local echo', () => {
    const sdkEvent = (status) => ({
      getType: () => 'm.room.message', getStateKey: () => undefined,
      getContent: () => ({}), getSender: () => '@gm:m', getId: () => '$e',
      getTs: () => 1, getRoomId: () => '!r:m', getUnsigned: () => ({}), status,
    });
    expect(mapMatrixEvent(sdkEvent('sending')).local_echo).toBe(true);
    expect(mapMatrixEvent(sdkEvent(null)).local_echo).toBe(false);
  });

  it('dispatches CHAT_MESSAGE for foreign messages regardless of historical flag', async () => {
    const chat = makeChat('@gm:m');
    await handleTimelineEvent(chat, {
      type: 'm.room.message',
      sender: '@player:m',
      event_id: '$foreign',
      content: { msgtype: 'm.text', body: 'hark' },
      _historical: true,
    });
    expect(dispatched.length).toBe(1);
    expect(dispatched[0].sender).toBe('@player:m');
  });
});
