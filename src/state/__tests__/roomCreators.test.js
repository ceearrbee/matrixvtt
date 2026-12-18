/**
 * Room version 12 (MSC4289) makes the m.room.create sender and
 * content.additional_creators the room's creators. They hold infinite power
 * and are absent from m.room.power_levels users, so power read from the
 * power_levels content alone calls the creator a player.
 */
import { describe, it, expect, vi } from 'vitest';
import { roomCreators, withCreators, readRoomCreators } from '../room-creators.js';
import { isGM, getAllGmUserIds, getGmUserIds, powerLevelOf } from '../reader.js';
import { handleStateEvent, loadInitialState } from '../syncer.js';
import { computeNewPowerLevels } from '../../widget/capabilities.js';
import { EVENT_TYPES } from '../../utils/constants.js';

const ME = '@me:matrix.org';
const CO = '@co:matrix.org';

const create = (roomVersion, extra = {}) => ({
  type: EVENT_TYPES.ROOM_CREATE,
  state_key: '',
  sender: ME,
  content: { room_version: roomVersion, ...extra },
});

describe('roomCreators', () => {
  it('names the sender of a v12 create event', () => {
    expect(roomCreators(create('12'))).toEqual([ME]);
  });

  it('adds additional_creators', () => {
    expect(roomCreators(create('12', { additional_creators: [CO] }))).toEqual([ME, CO]);
  });

  it('is empty for room versions before 12', () => {
    expect(roomCreators(create('11', { additional_creators: [CO] }))).toEqual([]);
    expect(roomCreators(create('10'))).toEqual([]);
  });

  it('treats a missing room_version as version 1', () => {
    expect(roomCreators({ sender: ME, content: {} })).toEqual([]);
  });

  it('treats a room version the SDK does not list as v12 semantics', () => {
    expect(roomCreators(create('org.example.v13'))).toEqual([ME]);
  });

  it('is empty without a create event', () => {
    expect(roomCreators(undefined)).toEqual([]);
  });
});

describe('withCreators', () => {
  it('returns the same content when the room has no creators', () => {
    const pl = { users: { '@gm:m': 50 } };
    expect(withCreators(pl, [])).toBe(pl);
  });

  it('puts creators above every level without changing the input', () => {
    const pl = { users: { '@gm:m': 50 }, users_default: 0 };
    const next = withCreators(pl, [ME]);
    expect(next.users[ME]).toBe(Infinity);
    expect(next.users['@gm:m']).toBe(50);
    expect(pl.users[ME]).toBeUndefined();
  });

  it('works when power_levels has no users map or is missing', () => {
    expect(powerLevelOf(withCreators({}, [ME]), ME)).toBe(Infinity);
    expect(powerLevelOf(withCreators(null, [ME]), ME)).toBe(Infinity);
  });
});

describe('readRoomCreators', () => {
  it('reads the create event through the state API', async () => {
    const api = { receiveStateEvents: vi.fn().mockResolvedValue([create('12')]) };
    expect(await readRoomCreators(api)).toEqual([ME]);
    expect(api.receiveStateEvents).toHaveBeenCalledWith(EVENT_TYPES.ROOM_CREATE, {});
  });

  it('returns null when the read fails, so the caller decides', async () => {
    const api = { receiveStateEvents: vi.fn().mockRejectedValue(new Error('denied')) };
    expect(await readRoomCreators(api)).toBeNull();
  });
});

describe('creator power in the state manager', () => {
  const emptyUsers = { type: EVENT_TYPES.POWER_LEVELS, content: { users: {}, users_default: 0 } };

  async function loaded(createEvent, plEvent = emptyUsers) {
    const api = {
      receiveStateEvents: vi.fn(async (type) => {
        if (type === EVENT_TYPES.ROOM_CREATE) return createEvent ? [createEvent] : [];
        if (type === EVENT_TYPES.POWER_LEVELS) return [plEvent];
        return [];
      }),
    };
    const sm = {
      widgetManager: { getApi: () => api, userId: ME },
      yjs: { loadSnapshot: vi.fn() },
      roomMembers: [],
    };
    await loadInitialState(sm);
    return sm;
  }

  it('a v12 creator is a GM with an empty users map', async () => {
    const sm = await loaded(create('12'));
    expect(isGM(sm)).toBe(true);
    expect(sm.powerLevels.users).toEqual({ [ME]: Infinity });
  });

  it('an additional creator is a GM', async () => {
    const sm = await loaded(create('12', { additional_creators: [CO] }));
    sm.widgetManager.userId = CO;
    expect(isGM(sm)).toBe(true);
  });

  it('a v11 room behaves as before: nobody is GM until power_levels says so', async () => {
    const sm = await loaded(create('11'));
    expect(isGM(sm)).toBe(false);
  });

  it('getAllGmUserIds and getGmUserIds include creators', async () => {
    const sm = await loaded(create('12', { additional_creators: [CO] }));
    sm.roomMembers = [{ userId: ME }, { userId: '@p:m' }];
    expect(getAllGmUserIds(sm).sort()).toEqual([CO, ME]);
    expect(getGmUserIds(sm)).toEqual([CO]);
  });

  it('a refresh that cannot read the create event keeps the creators it had', async () => {
    const sm = await loaded(create('12'));
    const api = sm.widgetManager.getApi();
    const read = api.receiveStateEvents.getMockImplementation();
    api.receiveStateEvents.mockImplementation(async (type) => {
      if (type === EVENT_TYPES.ROOM_CREATE) throw new Error('timeout');
      return read(type);
    });
    await loadInitialState(sm);
    expect(isGM(sm)).toBe(true);
  });

  it('retries a first load whose create read fails', async () => {
    vi.useFakeTimers();
    try {
      let failures = 1;
      const api = {
        receiveStateEvents: vi.fn(async (type) => {
          if (type === EVENT_TYPES.ROOM_CREATE) {
            if (failures-- > 0) throw new Error('timeout');
            return [create('12')];
          }
          if (type === EVENT_TYPES.POWER_LEVELS) return [emptyUsers];
          return [];
        }),
      };
      const sm = { widgetManager: { getApi: () => api, userId: ME }, yjs: { loadSnapshot: vi.fn() }, roomMembers: [] };
      const loading = loadInitialState(sm);
      await vi.runAllTimersAsync();
      await loading;
      expect(isGM(sm)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a later power_levels event keeps the creators', async () => {
    const sm = await loaded(create('12'));
    handleStateEvent(sm, { type: EVENT_TYPES.POWER_LEVELS, content: { users: { '@gm:m': 50 } } });
    expect(isGM(sm)).toBe(true);
    expect(getAllGmUserIds(sm)).toContain('@gm:m');
  });

  it('reads the create event before power_levels', async () => {
    const api = { receiveStateEvents: vi.fn().mockResolvedValue([]) };
    const sm = { widgetManager: { getApi: () => api }, yjs: { loadSnapshot: vi.fn() } };
    await loadInitialState(sm);
    const types = api.receiveStateEvents.mock.calls.map(([type]) => type);
    expect(types.slice(0, 2)).toEqual([EVENT_TYPES.ROOM_CREATE, EVENT_TYPES.POWER_LEVELS]);
  });

  it('a room with no create event leaves no creators from an earlier room', async () => {
    const sm = await loaded(null);
    sm.roomCreators = [CO];
    await loadInitialState(sm);
    expect(sm.roomCreators).toEqual([]);
  });
});

describe('computeNewPowerLevels in a v12 room', () => {
  const current = { users: { '@old:m': 50 }, users_default: 0 };

  it('never lists a creator in users', () => {
    const next = computeNewPowerLevels(current, [ME, '@gm:m'], [ME]);
    expect(next.users[ME]).toBeUndefined();
    expect(next.users['@gm:m']).toBe(50);
    expect(next.users['@old:m']).toBe(50);
  });

  it('still promotes every GM when the room has no creators', () => {
    const next = computeNewPowerLevels(current, [ME]);
    expect(next.users[ME]).toBe(50);
  });
});
