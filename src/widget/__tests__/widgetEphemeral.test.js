// Widget mode sends ping and measure through the MSC3819 to-device
// capability, and only when the host granted it.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Subject } from 'rxjs';
import {
  canSendToDevice, sendToDeviceMembers, observeToDevice, stopObservingToDevice,
} from '../widget-ephemeral.js';
import { buildCapabilities, toDeviceCapability } from '../capabilities.js';
import { WidgetManager } from '../WidgetManager.js';
import { EVENT_TYPES, VTT_EVENTS } from '../../utils/constants.js';

const ROOM = '!room:s';

function member(userId) {
  return { type: EVENT_TYPES.ROOM_MEMBER, state_key: userId, content: { membership: 'join' } };
}

function makeWm({ granted = null, members = ['@me:s', '@a:s'], send = vi.fn().mockResolvedValue(undefined) } = {}) {
  const streams = new Map();
  const widgetApi = {
    hasCapabilities: vi.fn(([cap]) => granted === null || granted.includes(cap)),
    sendToDeviceMessage: send,
    observeToDeviceMessages: vi.fn((type) => {
      if (!streams.has(type)) streams.set(type, new Subject());
      return streams.get(type);
    }),
    receiveStateEvents: vi.fn().mockResolvedValue(members.map(member)),
  };
  const wm = new WidgetManager();
  wm.widgetApi = widgetApi;
  wm.roomId = ROOM;
  wm.userId = '@me:s';
  wm._roomIdsSupported = false;
  return { wm, widgetApi, streams };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('to-device capabilities', () => {
  it('names the MSC3819 send and receive strings for ping and measure', () => {
    const caps = buildCapabilities();
    for (const t of [EVENT_TYPES.PING, EVENT_TYPES.MEASURE]) {
      expect(caps).toContain(`org.matrix.msc3819.send.to_device:${t}`);
      expect(caps).toContain(`org.matrix.msc3819.receive.to_device:${t}`);
    }
    expect(toDeviceCapability('send', EVENT_TYPES.PING)).toBe(`org.matrix.msc3819.send.to_device:${EVENT_TYPES.PING}`);
  });

  it('keeps the room-event capabilities for the timeline fallback', () => {
    expect(buildCapabilities()).toContain(`org.matrix.msc2762.send.event:${EVENT_TYPES.PING}`);
  });
});

describe('canSendToDevice', () => {
  it('is true only when the host granted the send capability for that type', () => {
    const { wm } = makeWm({ granted: [toDeviceCapability('send', EVENT_TYPES.PING)] });
    expect(canSendToDevice(wm, EVENT_TYPES.PING)).toBe(true);
    expect(canSendToDevice(wm, EVENT_TYPES.MEASURE)).toBe(false);
  });

  it('is false in the standalone stub and for a host without to-device support', () => {
    const { wm } = makeWm();
    wm.isWidgetStub = true;
    expect(canSendToDevice(wm, EVENT_TYPES.PING)).toBe(false);
    const bare = makeWm().wm;
    delete bare.widgetApi.sendToDeviceMessage;
    expect(canSendToDevice(bare, EVENT_TYPES.PING)).toBe(false);
  });
});

describe('sendToDeviceMembers', () => {
  it('makes one unencrypted call to every other joined member', async () => {
    const { wm, widgetApi } = makeWm({ members: ['@me:s', '@a:s', '@b:s'] });
    await sendToDeviceMembers(wm, EVENT_TYPES.MEASURE, { x1_frac: 1 });
    expect(widgetApi.sendToDeviceMessage).toHaveBeenCalledTimes(1);
    const [type, encrypted, map] = widgetApi.sendToDeviceMessage.mock.calls[0];
    expect(type).toBe(EVENT_TYPES.MEASURE);
    expect(encrypted).toBe(false);
    expect(Object.keys(map).sort()).toEqual(['@a:s', '@b:s']);
    expect(map['@a:s']['*']).toEqual({ x1_frac: 1, room_id: ROOM });
  });

  it('reads the member list once for a burst of sends', async () => {
    const { wm, widgetApi } = makeWm();
    await sendToDeviceMembers(wm, EVENT_TYPES.MEASURE, {});
    await sendToDeviceMembers(wm, EVENT_TYPES.MEASURE, {});
    const memberReads = widgetApi.receiveStateEvents.mock.calls.filter((c) => c[0] === EVENT_TYPES.ROOM_MEMBER);
    expect(memberReads).toHaveLength(1);
    expect(widgetApi.sendToDeviceMessage).toHaveBeenCalledTimes(2);
  });

  it('sends nothing when nobody else is in the room', async () => {
    const { wm, widgetApi } = makeWm({ members: ['@me:s'] });
    await sendToDeviceMembers(wm, EVENT_TYPES.PING, {});
    expect(widgetApi.sendToDeviceMessage).not.toHaveBeenCalled();
  });

  it('notes a rate limit so queued writes pause too', async () => {
    const limited = Object.assign(new Error('slow'), { status: 429, data: { retry_after_ms: 1 } });
    const send = vi.fn().mockRejectedValue(limited);
    const { wm } = makeWm({ send });
    const note = vi.spyOn(wm, '_noteRateLimit');
    await expect(wm.sendEphemeral(EVENT_TYPES.PING, {})).rejects.toBe(limited);
    expect(send).toHaveBeenCalledTimes(2);
    expect(note).toHaveBeenCalledWith(limited);
  });
});

describe('WidgetManager public API', () => {
  it('exposes canSendEphemeral and sendEphemeral like ClientManager', async () => {
    const { wm, widgetApi } = makeWm();
    expect(wm.canSendEphemeral(EVENT_TYPES.PING)).toBe(true);
    expect(wm.canSendEphemeral(EVENT_TYPES.ROOM_MESSAGE)).toBe(false);
    await wm.sendEphemeral(EVENT_TYPES.PING, { x_frac: 1 });
    expect(widgetApi.sendToDeviceMessage).toHaveBeenCalledTimes(1);
  });
});

describe('observeToDevice', () => {
  function capture() {
    const seen = [];
    const handler = (e) => seen.push(e.detail);
    window.addEventListener(VTT_EVENTS.TIMELINE_EVENT, handler);
    return { seen, stop: () => window.removeEventListener(VTT_EVENTS.TIMELINE_EVENT, handler) };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const content = { x_frac: 5, y_frac: 6, room_id: ROOM };

  it('re-dispatches a joined member\'s ping as a live timeline event', async () => {
    const { wm, streams } = makeWm();
    const { seen, stop } = capture();
    observeToDevice(wm);
    streams.get(EVENT_TYPES.PING).next({ type: EVENT_TYPES.PING, sender: '@a:s', encrypted: false, content });
    await flush();
    stop();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ type: EVENT_TYPES.PING, sender: '@a:s', _historical: false });
    stopObservingToDevice(wm);
  });

  it('drops non-members and other rooms', async () => {
    const { wm, streams } = makeWm();
    const { seen, stop } = capture();
    observeToDevice(wm);
    const ping = streams.get(EVENT_TYPES.PING);
    ping.next({ type: EVENT_TYPES.PING, sender: '@stranger:s', encrypted: false, content });
    ping.next({ type: EVENT_TYPES.PING, sender: '@a:s', encrypted: false, content: { ...content, room_id: '!x:s' } });
    await flush();
    stop();
    expect(seen).toHaveLength(0);
    stopObservingToDevice(wm);
  });

  it('reads the member list again for a sender who joined after it was cached', async () => {
    const { wm, streams, widgetApi } = makeWm();
    const { seen, stop } = capture();
    observeToDevice(wm);
    const ping = streams.get(EVENT_TYPES.PING);
    ping.next({ type: EVENT_TYPES.PING, sender: '@a:s', encrypted: false, content });
    await flush();
    widgetApi.receiveStateEvents.mockResolvedValue(['@me:s', '@a:s', '@new:s'].map(member));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2000);
    ping.next({ type: EVENT_TYPES.PING, sender: '@new:s', encrypted: false, content });
    await flush();
    stop();
    expect(seen.map((d) => d.sender)).toEqual(['@a:s', '@new:s']);
    stopObservingToDevice(wm);
  });

  it('does not re-read the member list for every stranger in a burst', async () => {
    const { wm, streams, widgetApi } = makeWm();
    observeToDevice(wm);
    const ping = streams.get(EVENT_TYPES.PING);
    for (let i = 0; i < 5; i++) ping.next({ type: EVENT_TYPES.PING, sender: `@s${i}:s`, encrypted: false, content });
    await flush();
    expect(widgetApi.receiveStateEvents.mock.calls.length).toBeLessThanOrEqual(2);
    stopObservingToDevice(wm);
  });

  it('subscribes only to types the host let it receive', () => {
    const { wm, widgetApi } = makeWm({ granted: [toDeviceCapability('receive', EVENT_TYPES.MEASURE)] });
    observeToDevice(wm);
    expect(widgetApi.observeToDeviceMessages.mock.calls.map((c) => c[0])).toEqual([EVENT_TYPES.MEASURE]);
    stopObservingToDevice(wm);
  });

  it('stops delivering after stopObservingToDevice', async () => {
    const { wm, streams } = makeWm();
    const { seen, stop } = capture();
    observeToDevice(wm);
    stopObservingToDevice(wm);
    streams.get(EVENT_TYPES.PING).next({ type: EVENT_TYPES.PING, sender: '@a:s', encrypted: false, content });
    await flush();
    stop();
    expect(seen).toHaveLength(0);
  });
});
