// Standalone mode sends ping and measure as one sendToDevice call to the
// other joined members, and turns incoming to-device events back into the
// timeline events the chat intake already handles.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { canSendToDevice, sendToDeviceMembers, routeToDeviceEvent } from '../client-ephemeral.js';
import { ClientManager } from '../ClientManager.js';
import { MatrixApiAdapter } from '../MatrixApiAdapter.js';
import { EVENT_TYPES, VTT_EVENTS } from '../../utils/constants.js';

const ROOM = '!room:s';

function makeSdk({ members = ['@me:s', '@a:s', '@b:s'], sendToDevice = vi.fn().mockResolvedValue({}) } = {}) {
  const room = {
    getJoinedMembers: () => members.map((userId) => ({ userId })),
    getMember: (id) => (members.includes(id) ? { membership: 'join' } : null),
  };
  return { sendToDevice, getRoom: vi.fn(() => room), on: vi.fn(), off: vi.fn() };
}

function makeCm(sdk) {
  return { roomId: ROOM, userId: '@me:s', _client: { sdk } };
}

function toDeviceEvent(type, sender, content) {
  return { getType: () => type, getSender: () => sender, getContent: () => content };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('canSendToDevice', () => {
  it('is true when the sdk can send and the room is loaded', () => {
    expect(canSendToDevice(makeCm(makeSdk()))).toBe(true);
  });

  it('is false without sdk.sendToDevice or without the room', () => {
    expect(canSendToDevice(makeCm({ getRoom: () => ({}) }))).toBe(false);
    expect(canSendToDevice(makeCm({ sendToDevice: vi.fn(), getRoom: () => null }))).toBe(false);
    expect(canSendToDevice({ roomId: ROOM, userId: '@me:s', _client: null })).toBe(false);
  });
});

describe('sendToDeviceMembers', () => {
  it('makes one call that names every other joined member', async () => {
    const sdk = makeSdk();
    await sendToDeviceMembers(makeCm(sdk), EVENT_TYPES.PING, { x_frac: 1 });
    expect(sdk.sendToDevice).toHaveBeenCalledTimes(1);
    const [type, map] = sdk.sendToDevice.mock.calls[0];
    expect(type).toBe(EVENT_TYPES.PING);
    expect([...map.keys()].sort()).toEqual(['@a:s', '@b:s']);
    expect(map.get('@a:s').get('*')).toEqual({ x_frac: 1, room_id: ROOM });
  });

  it('sends nothing when nobody else is in the room', async () => {
    const sdk = makeSdk({ members: ['@me:s'] });
    await sendToDeviceMembers(makeCm(sdk), EVENT_TYPES.PING, {});
    expect(sdk.sendToDevice).not.toHaveBeenCalled();
  });

  it('retries once on a rate limit, then gives up', async () => {
    const limited = Object.assign(new Error('slow'), { httpStatus: 429, data: { retry_after_ms: 1 } });
    const sendToDevice = vi.fn().mockRejectedValueOnce(limited).mockResolvedValue({});
    await sendToDeviceMembers(makeCm(makeSdk({ sendToDevice })), EVENT_TYPES.MEASURE, {});
    expect(sendToDevice).toHaveBeenCalledTimes(2);

    const always = vi.fn().mockRejectedValue(limited);
    await expect(sendToDeviceMembers(makeCm(makeSdk({ sendToDevice: always })), EVENT_TYPES.MEASURE, {}))
      .rejects.toBe(limited);
    expect(always).toHaveBeenCalledTimes(2);
  });
});

describe('routeToDeviceEvent', () => {
  function capture() {
    const seen = [];
    const handler = (e) => seen.push(e.detail);
    window.addEventListener(VTT_EVENTS.TIMELINE_EVENT, handler);
    return { seen, stop: () => window.removeEventListener(VTT_EVENTS.TIMELINE_EVENT, handler) };
  }
  const content = { x_frac: 5, y_frac: 6, room_id: ROOM };

  it('re-dispatches a joined member\'s ping as a live timeline event', () => {
    const { seen, stop } = capture();
    routeToDeviceEvent({ _sdk: makeSdk(), _roomId: ROOM }, toDeviceEvent(EVENT_TYPES.PING, '@a:s', content));
    stop();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ type: EVENT_TYPES.PING, sender: '@a:s', _historical: false });
  });

  it('drops events from non-members, other rooms and other types', () => {
    const { seen, stop } = capture();
    const adapter = { _sdk: makeSdk(), _roomId: ROOM };
    routeToDeviceEvent(adapter, toDeviceEvent(EVENT_TYPES.PING, '@stranger:s', content));
    routeToDeviceEvent(adapter, toDeviceEvent(EVENT_TYPES.PING, '@a:s', { ...content, room_id: '!x:s' }));
    routeToDeviceEvent(adapter, toDeviceEvent('m.room.message', '@a:s', content));
    stop();
    expect(seen).toHaveLength(0);
  });
});

describe('ClientManager and MatrixApiAdapter wiring', () => {
  it('ClientManager exposes the same ephemeral methods the widget manager has', async () => {
    const sdk = makeSdk();
    const cm = new ClientManager();
    cm.roomId = ROOM;
    cm.userId = '@me:s';
    cm._client = { sdk };
    expect(cm.canSendEphemeral(EVENT_TYPES.PING)).toBe(true);
    expect(cm.canSendEphemeral(EVENT_TYPES.ROOM_MESSAGE)).toBe(false);
    await cm.sendEphemeral(EVENT_TYPES.PING, { x_frac: 1 });
    expect(sdk.sendToDevice).toHaveBeenCalledTimes(1);
  });

  it('MatrixApiAdapter listens for toDeviceEvent', () => {
    const sdk = makeSdk();
    const adapter = new MatrixApiAdapter({ sdk, userId: '@me:s', status: 'connected', onStatusUpdate: vi.fn(() => () => {}) }, ROOM);
    expect(sdk.on.mock.calls.map((c) => c[0])).toContain('toDeviceEvent');
    adapter.stopSync();
    expect(sdk.off.mock.calls.map((c) => c[0])).toContain('toDeviceEvent');
  });
});
