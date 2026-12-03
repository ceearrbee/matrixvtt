import { describe, it, expect, vi } from 'vitest';
import {
  GM_ROOM_FOR, findGmRoom, ensureGmRoom, isLinkedGmRoomMessage, joinIfGmRoomInvite, linkedGmRooms,
} from '../gm-room.js';

const CAMPAIGN = '!campaign:hs';
const ME = '@player:hs';
const GM = '@gm:hs';

function makeRoom({ roomId, linkedTo = CAMPAIGN, creator = ME, membership = 'join', members = {} }) {
  return {
    roomId,
    getMyMembership: () => membership,
    currentState: {
      getStateEvents: (type) => (type === 'm.room.create'
        ? { getContent: () => (linkedTo ? { [GM_ROOM_FOR]: linkedTo } : {}), getSender: () => creator }
        : null),
    },
    getMember: (userId) => (members[userId] ? { membership: members[userId] } : null),
  };
}

const OUTSIDER = '@outsider:hs';
const CAMPAIGN_MEMBERS = { [ME]: 'join', [GM]: 'join', '@ann:hs': 'join', '@bob:hs': 'join', [OUTSIDER]: 'leave' };

function makeClient(rooms = [], { createRoom = vi.fn().mockResolvedValue('!new:hs') } = {}) {
  const campaign = { roomId: CAMPAIGN, getMember: (id) => (CAMPAIGN_MEMBERS[id] ? { membership: CAMPAIGN_MEMBERS[id] } : null) };
  return {
    sdk: {
      getRooms: () => rooms,
      getRoom: (id) => (id === CAMPAIGN ? campaign : rooms.find((r) => r.roomId === id) ?? null),
      invite: vi.fn().mockResolvedValue({}),
      joinRoom: vi.fn().mockResolvedValue({}),
    },
    createRoom,
  };
}

function message(type = 'm.room.message', sender = ME) {
  return { getType: () => type, isState: () => false, getSender: () => sender };
}

const sdk = (rooms = []) => makeClient(rooms).sdk;

describe('findGmRoom', () => {
  it('finds the joined room I created for this campaign', () => {
    const mine = makeRoom({ roomId: '!mine:hs' });
    const rooms = [
      makeRoom({ roomId: '!other-campaign:hs', linkedTo: '!elsewhere:hs' }),
      makeRoom({ roomId: '!someone-elses:hs', creator: '@other:hs' }),
      makeRoom({ roomId: '!plain:hs', linkedTo: null }),
      makeRoom({ roomId: '!left:hs', membership: 'leave' }),
      mine,
    ];
    expect(findGmRoom(makeClient(rooms).sdk, CAMPAIGN, ME)).toBe(mine);
  });

  it('returns null when there is none', () => {
    expect(findGmRoom(makeClient([]).sdk, CAMPAIGN, ME)).toBeNull();
  });
});

describe('ensureGmRoom', () => {
  it('creates a linked room that invites the GMs when none exists', async () => {
    const client = makeClient([]);
    const roomId = await ensureGmRoom(client, {
      campaignRoomId: CAMPAIGN, campaignName: 'Tomb', myUserId: ME, gmUserIds: [GM],
    });
    expect(roomId).toBe('!new:hs');
    const [name, opts] = client.createRoom.mock.calls[0];
    expect(name).toContain('Tomb');
    expect(opts.creationContent).toEqual({ [GM_ROOM_FOR]: CAMPAIGN });
    expect(opts.invite).toEqual([GM]);
  });

  it('reuses the existing room and invites a GM who is not in it yet', async () => {
    const newGm = '@gm2:hs';
    const room = makeRoom({ roomId: '!mine:hs', members: { [GM]: 'join' } });
    const client = makeClient([room]);
    const roomId = await ensureGmRoom(client, {
      campaignRoomId: CAMPAIGN, campaignName: 'Tomb', myUserId: ME, gmUserIds: [GM, newGm],
    });
    expect(roomId).toBe('!mine:hs');
    expect(client.createRoom).not.toHaveBeenCalled();
    expect(client.sdk.invite).toHaveBeenCalledTimes(1);
    expect(client.sdk.invite).toHaveBeenCalledWith('!mine:hs', newGm);
  });

  it('creates one room when two rolls ask at once', async () => {
    let finish;
    const createRoom = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    const client = makeClient([], { createRoom });
    const opts = { campaignRoomId: '!race:hs', campaignName: 'Tomb', myUserId: ME, gmUserIds: [GM] };
    const first = ensureGmRoom(client, opts);
    const second = ensureGmRoom(client, opts);
    finish('!created:hs');
    expect(await first).toBe('!created:hs');
    expect(await second).toBe('!created:hs');
    expect(await ensureGmRoom(client, opts)).toBe('!created:hs');
    expect(createRoom).toHaveBeenCalledTimes(1);
  });

  it('creates a new room after a failed create', async () => {
    const createRoom = vi.fn().mockRejectedValueOnce(new Error('429')).mockResolvedValueOnce('!second:hs');
    const client = makeClient([], { createRoom });
    const opts = { campaignRoomId: '!retry:hs', campaignName: 'Tomb', myUserId: ME, gmUserIds: [GM] };
    await expect(ensureGmRoom(client, opts)).rejects.toThrow('429');
    expect(await ensureGmRoom(client, opts)).toBe('!second:hs');
  });

  it('refuses when the room has no GM to send to', async () => {
    const client = makeClient([]);
    await expect(ensureGmRoom(client, {
      campaignRoomId: CAMPAIGN, campaignName: 'Tomb', myUserId: ME, gmUserIds: [],
    })).rejects.toThrow(/no GM/i);
    expect(client.createRoom).not.toHaveBeenCalled();
  });
});

describe('isLinkedGmRoomMessage', () => {
  it('accepts a chat message from a room linked to this campaign', () => {
    expect(isLinkedGmRoomMessage(sdk(), makeRoom({ roomId: '!g:hs' }), message(), CAMPAIGN)).toBe(true);
  });

  it('ignores other rooms, other event types and state events', () => {
    expect(isLinkedGmRoomMessage(sdk(), makeRoom({ roomId: '!g:hs', linkedTo: '!x:hs' }), message(), CAMPAIGN)).toBe(false);
    expect(isLinkedGmRoomMessage(sdk(), makeRoom({ roomId: '!g:hs' }), message('m.reaction'), CAMPAIGN)).toBe(false);
    const state = { getType: () => 'm.room.message', isState: () => true, getSender: () => ME };
    expect(isLinkedGmRoomMessage(sdk(), makeRoom({ roomId: '!g:hs' }), state, CAMPAIGN)).toBe(false);
  });

  it('ignores rooms an outsider made and messages an outsider sent', () => {
    const outsiderRoom = makeRoom({ roomId: '!fake:hs', creator: OUTSIDER });
    expect(isLinkedGmRoomMessage(sdk(), outsiderRoom, message(), CAMPAIGN)).toBe(false);
    expect(isLinkedGmRoomMessage(sdk(), makeRoom({ roomId: '!g:hs' }), message('m.room.message', OUTSIDER), CAMPAIGN)).toBe(false);
  });
});

describe('joinIfGmRoomInvite', () => {
  it('joins an invite to a room linked to this campaign', () => {
    const client = makeClient();
    const room = makeRoom({ roomId: '!g:hs', membership: 'invite', creator: '@player:hs' });
    joinIfGmRoomInvite(client.sdk, room, 'invite', CAMPAIGN);
    expect(client.sdk.joinRoom).toHaveBeenCalledWith('!g:hs');
  });

  it('leaves other invites alone', () => {
    const client = makeClient();
    joinIfGmRoomInvite(client.sdk, makeRoom({ roomId: '!x:hs', linkedTo: '!elsewhere:hs' }), 'invite', CAMPAIGN);
    joinIfGmRoomInvite(client.sdk, makeRoom({ roomId: '!y:hs', linkedTo: null }), 'invite', CAMPAIGN);
    joinIfGmRoomInvite(client.sdk, makeRoom({ roomId: '!z:hs' }), 'join', CAMPAIGN);
    expect(client.sdk.joinRoom).not.toHaveBeenCalled();
  });

  it('does not join a linked room an outsider made', () => {
    const client = makeClient();
    joinIfGmRoomInvite(client.sdk, makeRoom({ roomId: '!fake:hs', membership: 'invite', creator: OUTSIDER }), 'invite', CAMPAIGN);
    expect(client.sdk.joinRoom).not.toHaveBeenCalled();
  });
});

describe('linkedGmRooms', () => {
  it('lists every joined room linked to this campaign, whoever made it', () => {
    const fromAnn = makeRoom({ roomId: '!ann:hs', creator: '@ann:hs' });
    const fromBob = makeRoom({ roomId: '!bob:hs', creator: '@bob:hs' });
    const rooms = [fromAnn, fromBob, makeRoom({ roomId: '!x:hs', linkedTo: '!elsewhere:hs' }),
      makeRoom({ roomId: '!i:hs', membership: 'invite' }), makeRoom({ roomId: '!fake:hs', creator: OUTSIDER })];
    expect(linkedGmRooms(makeClient(rooms).sdk, CAMPAIGN)).toEqual([fromAnn, fromBob]);
  });
});
