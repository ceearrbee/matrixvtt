/**
 * In a v12 room the creators hold infinite power and the homeserver rejects
 * an m.room.power_levels event that lists one in `users`. The GM/player split
 * must leave the creator out and still promote the other GMs.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const ME = '@me:matrix.org';

function stateEvent(content, sender = ME) {
  return { getContent: () => content, getSender: () => sender };
}

function makeRoom(roomVersion, powerLevels) {
  const byType = {
    'm.room.create': stateEvent({ room_version: roomVersion }),
    'm.room.power_levels': stateEvent(powerLevels),
  };
  return { currentState: { getStateEvents: vi.fn((type) => byType[type]) } };
}

async function makeManager(room, roomState = []) {
  const sendVTTEvent = vi.fn().mockResolvedValue({});
  vi.doMock('../MatrixClient.js', () => ({
    MatrixClient: class {
      constructor() {
        Object.assign(this, {
          start: vi.fn().mockResolvedValue({}),
          stop: vi.fn().mockResolvedValue({}),
          sendVTTEvent,
          sdk: { getCapabilities: vi.fn().mockResolvedValue({}), getRoom: () => room, roomState: vi.fn().mockResolvedValue(roomState) },
          getCapabilities: vi.fn().mockResolvedValue({}),
        });
      }
    },
  }));
  vi.doMock('../MatrixApiAdapter.js', () => ({ MatrixApiAdapter: class { stopSync() {} } }));
  const { ClientManager } = await import('../ClientManager.js');
  const manager = new ClientManager();
  manager.setCredentials('https://matrix.org', 'tok', ME, '!room:matrix.org');
  await manager.init();
  return { manager, sendVTTEvent };
}

describe('ClientManager.setRoomPowerLevels in a v12 room', () => {
  beforeEach(() => { vi.resetModules(); vi.restoreAllMocks(); });

  it('does not list the creator in users', async () => {
    const { manager, sendVTTEvent } = await makeManager(
      makeRoom('12', { users: {}, users_default: 0 }));

    await manager.setRoomPowerLevels([ME, '@gm:matrix.org']);

    const content = sendVTTEvent.mock.calls[0][3];
    expect(content.users[ME]).toBeUndefined();
    expect(content.users['@gm:matrix.org']).toBe(50);
  });

  it('lists the creator at 50 in a v11 room that has no entry for them', async () => {
    const { manager, sendVTTEvent } = await makeManager(
      makeRoom('11', { users: {}, users_default: 0 }));

    await manager.setRoomPowerLevels([ME]);

    expect(sendVTTEvent.mock.calls[0][3].users[ME]).toBe(50);
  });

  it('reads power levels from the server before /sync has the room', async () => {
    const { manager, sendVTTEvent } = await makeManager(null, [
      { type: 'm.room.create', sender: ME, content: { room_version: '12' } },
      { type: 'm.room.power_levels', content: { users: { '@admin:matrix.org': 100 }, state_default: 50 } },
    ]);

    await manager.setRoomPowerLevels([ME]);

    const content = sendVTTEvent.mock.calls[0][3];
    expect(content.state_default).toBe(50);
    expect(content.users['@admin:matrix.org']).toBe(100);
    expect(content.users[ME]).toBeUndefined();
  });

  it('refuses to write when the server returns no power levels', async () => {
    const { manager, sendVTTEvent } = await makeManager(null, [
      { type: 'm.room.create', sender: ME, content: { room_version: '11' } },
    ]);

    await expect(manager.setRoomPowerLevels([ME])).rejects.toThrow(/power levels/i);
    expect(sendVTTEvent).not.toHaveBeenCalled();
  });
});
