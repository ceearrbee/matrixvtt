/**
 * Widget mode in a v12 room: the creator is absent from power_levels users,
 * so the power-level read must also read m.room.create, and the widget must
 * hold the capability to receive it.
 */
import { describe, it, expect, vi } from 'vitest';
import { getUserPowerLevel, setRoomPowerLevels } from '../widget/room-adapter.js';
import { buildCapabilities } from '../widget/capabilities.js';
import { EVENT_TYPES } from '../utils/constants.js';

const ME = '@me:matrix.org';

function makeWm(roomVersion) {
  const events = {
    [EVENT_TYPES.ROOM_CREATE]: [{ sender: ME, content: { room_version: roomVersion } }],
    [EVENT_TYPES.POWER_LEVELS]: [{ content: { users: {}, users_default: 0 } }],
  };
  return /** @type {any} */ ({
    widgetApi: { receiveStateEvents: vi.fn(async (type) => events[type] ?? []) },
    sendStateEvent: vi.fn().mockResolvedValue({}),
    isWidgetStub: false,
    userId: ME,
    roomId: '!room:matrix.org',
    _roomIdsSupported: null,
    _canEditCache: { value: null, expiry: 0 },
  });
}

describe('widget power level in a v12 room', () => {
  it('reports the creator above GM level when power_levels lists nobody', async () => {
    expect(await getUserPowerLevel(makeWm('12'))).toBeGreaterThanOrEqual(50);
  });

  it('keeps a v11 member with no listed level at 0', async () => {
    expect(await getUserPowerLevel(makeWm('11'))).toBe(0);
  });

  it('still answers when the host denies reading m.room.create', async () => {
    const wm = makeWm('12');
    wm.widgetApi.receiveStateEvents.mockImplementation(async (type) => {
      if (type === EVENT_TYPES.ROOM_CREATE) throw new Error('capability denied');
      return [{ content: { users: { [ME]: 100 }, users_default: 0 } }];
    });
    expect(await getUserPowerLevel(wm)).toBe(100);
  });

  it('does not list the creator in users when splitting GM and player levels', async () => {
    const wm = makeWm('12');
    await setRoomPowerLevels(wm, [ME, '@gm:matrix.org']);
    const content = wm.sendStateEvent.mock.calls[0][2];
    expect(content.users[ME]).toBeUndefined();
    expect(content.users['@gm:matrix.org']).toBe(50);
  });
});

describe('widget capabilities', () => {
  it('asks to receive m.room.create state', () => {
    expect(buildCapabilities())
      .toContain(`org.matrix.msc2762.receive.state_event:${EVENT_TYPES.ROOM_CREATE}`);
  });
});
