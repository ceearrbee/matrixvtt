// Ping and measure are short-lived, so they ride to-device messages to the
// joined members instead of the room timeline. The timeline stays as the
// fallback for a bridge that cannot send to-device.
import { describe, it, expect, vi } from 'vitest';
import {
  EPHEMERAL_TYPES, acceptEphemeral, sendEphemeralEvent, toDeviceContentMap, toSdkContentMap,
} from '../utils/ephemeral-events.js';
import { EVENT_TYPES, VTT_EVENTS } from '../utils/constants.js';

const ROOM = '!room:s';
const joined = (...ids) => (id) => ids.includes(id);
const pingContent = { x_frac: 1, y_frac: 2, color: '#ff4444', room_id: ROOM };

describe('EPHEMERAL_TYPES', () => {
  it('lists ping, measure and ask only', () => {
    expect([...EPHEMERAL_TYPES].sort()).toEqual([EVENT_TYPES.ASK, EVENT_TYPES.MEASURE, EVENT_TYPES.PING].sort());
  });
});

describe('sendEphemeralEvent', () => {
  it('sends to-device when the bridge can, and skips the timeline', async () => {
    const state = {
      canSendEphemeral: vi.fn(() => true),
      sendEphemeral: vi.fn().mockResolvedValue(undefined),
      sendRoomEvent: vi.fn(),
    };
    await sendEphemeralEvent(state, EVENT_TYPES.PING, { x_frac: 1 });
    expect(state.canSendEphemeral).toHaveBeenCalledWith(EVENT_TYPES.PING);
    expect(state.sendEphemeral).toHaveBeenCalledWith(EVENT_TYPES.PING, { x_frac: 1 });
    expect(state.sendRoomEvent).not.toHaveBeenCalled();
  });

  it('falls back to the timeline when to-device is unavailable', async () => {
    const state = { canSendEphemeral: () => false, sendEphemeral: vi.fn(), sendRoomEvent: vi.fn().mockResolvedValue('e') };
    await sendEphemeralEvent(state, EVENT_TYPES.MEASURE, { a: 1 });
    expect(state.sendEphemeral).not.toHaveBeenCalled();
    expect(state.sendRoomEvent).toHaveBeenCalledWith(EVENT_TYPES.MEASURE, { a: 1 });
  });

  it('falls back to the timeline when a bridge has no ephemeral methods', async () => {
    const state = { sendRoomEvent: vi.fn().mockResolvedValue('e') };
    await sendEphemeralEvent(state, EVENT_TYPES.PING, { a: 1 });
    expect(state.sendRoomEvent).toHaveBeenCalledTimes(1);
  });

  it('falls back to the timeline when the to-device send fails', async () => {
    const state = {
      canSendEphemeral: () => true,
      sendEphemeral: vi.fn().mockRejectedValue(new Error('forbidden')),
      sendRoomEvent: vi.fn().mockResolvedValue('e'),
    };
    await sendEphemeralEvent(state, EVENT_TYPES.PING, { a: 1 });
    expect(state.sendRoomEvent).toHaveBeenCalledWith(EVENT_TYPES.PING, { a: 1 });
  });

  it('drops the event on a rate limit instead of loading the timeline', async () => {
    const limited = Object.assign(new Error('slow down'), { httpStatus: 429 });
    const state = {
      canSendEphemeral: () => true,
      sendEphemeral: vi.fn().mockRejectedValue(limited),
      sendRoomEvent: vi.fn(),
    };
    await expect(sendEphemeralEvent(state, EVENT_TYPES.PING, {})).rejects.toBe(limited);
    expect(state.sendRoomEvent).not.toHaveBeenCalled();
  });
});

describe('content maps', () => {
  it('addresses every device of each recipient with one shared content object', () => {
    const content = { a: 1 };
    expect(toDeviceContentMap(['@a:s', '@b:s'], content)).toEqual({
      '@a:s': { '*': content },
      '@b:s': { '*': content },
    });
  });

  it('builds the matrix-js-sdk Map shape', () => {
    const content = { a: 1 };
    const map = toSdkContentMap(['@a:s'], content);
    expect(map).toBeInstanceOf(Map);
    expect(map.get('@a:s')).toBeInstanceOf(Map);
    expect(map.get('@a:s').get('*')).toBe(content);
  });
});

describe('acceptEphemeral', () => {
  const base = { type: EVENT_TYPES.PING, sender: '@a:s', content: pingContent };

  it('turns a valid to-device event into a live timeline detail', () => {
    const detail = acceptEphemeral(base, { roomId: ROOM, isJoinedMember: joined('@a:s') });
    expect(detail).toMatchObject({ type: EVENT_TYPES.PING, sender: '@a:s', _historical: false });
    expect(detail.content.x_frac).toBe(1);
  });

  it('refuses a type outside the ephemeral list', () => {
    const event = { ...base, type: EVENT_TYPES.ROOM_MESSAGE };
    expect(acceptEphemeral(event, { roomId: ROOM, isJoinedMember: joined('@a:s') })).toBeNull();
  });

  it('refuses a sender who is not a joined member', () => {
    expect(acceptEphemeral(base, { roomId: ROOM, isJoinedMember: joined('@b:s') })).toBeNull();
  });

  it('refuses an event addressed to another room', () => {
    const event = { ...base, content: { ...pingContent, room_id: '!other:s' } };
    expect(acceptEphemeral(event, { roomId: ROOM, isJoinedMember: joined('@a:s') })).toBeNull();
  });

  it('refuses malformed envelopes', () => {
    const ok = { roomId: ROOM, isJoinedMember: joined('@a:s') };
    expect(acceptEphemeral({ ...base, content: null }, ok)).toBeNull();
    expect(acceptEphemeral({ ...base, content: { x_frac: 1 } }, ok)).toBeNull();
    expect(acceptEphemeral({ ...base, sender: 5 }, ok)).toBeNull();
    expect(acceptEphemeral(null, ok)).toBeNull();
  });
});

describe('the timeline event name', () => {
  it('is the one the chat intake already listens to', () => {
    expect(VTT_EVENTS.TIMELINE_EVENT).toBe('matrix:timeline-event');
  });
});
