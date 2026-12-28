/**
 * Wrapper that intercepts every "I picked a room" click with a
 * preview modal: Cancel must NOT call enterRoom; Confirm must.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../standalone/session.js', () => ({
  enterRoom: vi.fn(async () => {}),
}));

import { confirmAndEnterRoom, resumeRoom, showRoomPreview } from '../standalone/discovery/room-preview.js';
import { enterRoom } from '../standalone/session.js';

function makeApp(overrides = {}) {
  return {
    appLog: { add: vi.fn() },
    setError: vi.fn(),
    auth: {
      client: {
        getRoomName: vi.fn(async () => 'A Room'),
        getVttState: vi.fn(async () => null),
        getRoomState: vi.fn(async () => [
          { type: 'm.room.member', state_key: '@a:hs', content: { membership: 'join' } },
        ]),
        getRoomMembers: vi.fn(async () => []),
        resolveRoomAlias: vi.fn(),
      },
    },
    ...overrides,
  };
}

beforeEach(() => {
  document.body.innerHTML = '';
  enterRoom.mockClear();
});

describe('confirmAndEnterRoom', () => {
  it('shows the preview modal and calls enterRoom on Confirm', async () => {
    const app = makeApp();
    await confirmAndEnterRoom(app, '!room:hs', 'A Room');

    const modal = document.getElementById('room-preview-modal');
    expect(modal).toBeTruthy();
    expect(modal.textContent).toContain('A Room');

    modal.querySelector('[data-confirm]').click();
    expect(enterRoom).toHaveBeenCalledWith(app, '!room:hs', 'A Room', false, []);
    expect(document.getElementById('room-preview-modal')).toBeNull();
  });

  it('does NOT call enterRoom on Cancel', async () => {
    const app = makeApp();
    await confirmAndEnterRoom(app, '!room:hs', 'A Room');
    document.getElementById('room-preview-modal').querySelector('[data-cancel]').click();
    expect(enterRoom).not.toHaveBeenCalled();
    expect(document.getElementById('room-preview-modal')).toBeNull();
  });

  it('hides the Confirm button when the room is not found', () => {
    showRoomPreview(
      { roomId: '#nope:hs', name: '#nope:hs', memberCount: 0, accessible: false, notFound: true, vtt: null, characters: [], npcs: [], joinRule: null },
      { onConfirm: vi.fn() },
    );
    const modal = document.getElementById('room-preview-modal');
    expect(modal.querySelector('[data-confirm]')).toBeNull();
    expect(modal.textContent).toContain('not found');
  });

  it('offers no join for an encrypted room and says why', () => {
    showRoomPreview(
      { roomId: '!e:hs', name: 'Secret', memberCount: 3, accessible: true, encrypted: true, vtt: null, characters: [], npcs: [], joinRule: 'invite' },
      { onConfirm: vi.fn() },
    );
    const modal = document.getElementById('room-preview-modal');
    expect(modal.querySelector('[data-confirm]')).toBeNull();
    expect(modal.textContent).toMatch(/does not support encrypted rooms/i);
  });

  it('says a public room can be read by anyone who joins', () => {
    showRoomPreview(
      { roomId: '!p:hs', name: 'Open Table', memberCount: 9, accessible: true, vtt: null, characters: [], npcs: [], joinRule: 'public' },
      { onConfirm: vi.fn() },
    );
    expect(document.getElementById('room-preview-modal').textContent).toMatch(/anyone can join and read/i);
  });

  it('says a room with no campaign opens as plain chat', () => {
    showRoomPreview(
      { roomId: '!c:hs', name: 'Chat', memberCount: 4, accessible: true, vtt: null, characters: [], npcs: [], joinRule: 'invite' },
      { onConfirm: vi.fn() },
    );
    const text = document.getElementById('room-preview-modal').textContent;
    expect(text).toMatch(/opens as plain chat/i);
    expect(text).not.toMatch(/setup wizard/i);
  });

  it('shows "Request to join" label for knock-required rooms', () => {
    showRoomPreview(
      { roomId: '!r:hs', name: 'Knock Room', memberCount: 5, accessible: true, vtt: null, characters: [], npcs: [], joinRule: 'knock' },
      { onConfirm: vi.fn() },
    );
    const btn = document.querySelector('#room-preview-modal [data-confirm]');
    expect(btn.textContent).toBe('Request to join');
  });

  it('skips the preview modal when joining a raw room ID with no summary metadata', async () => {
    const app = makeApp({
      auth: {
        client: {
          getRoomName: vi.fn(async (id) => id),
          getVttState: vi.fn(async () => null),
          getRoomState: vi.fn(async () => []),
          getRoomMembers: vi.fn(async () => []),
          resolveRoomAlias: vi.fn(),
        },
      },
    });
    await confirmAndEnterRoom(app, '!opaque:hs', '!opaque:hs', false, ['hs']);
    expect(document.getElementById('room-preview-modal')).toBeNull();
    expect(enterRoom).toHaveBeenCalledWith(app, '!opaque:hs', 'Private room', false, ['hs']);
  });

  it('names a closed room by its public summary, and still goes straight on', async () => {
    const app = makeApp({
      auth: {
        client: {
          getRoomName: vi.fn(async (id, via) => (via.includes('hs') ? 'The Keep' : id)),
          getVttState: vi.fn(async () => null),
          getRoomState: vi.fn(async () => []),
          getRoomMembers: vi.fn(async () => []),
          resolveRoomAlias: vi.fn(),
        },
      },
    });
    await confirmAndEnterRoom(app, '!opaque:hs', '!opaque:hs', false, ['hs']);
    expect(enterRoom).toHaveBeenCalledWith(app, '!opaque:hs', 'The Keep', false, ['hs']);
  });

  it('uses a friendly fallback title instead of a raw room ID when previewing', () => {
    showRoomPreview(
      { roomId: '!opaque:hs', name: '!opaque:hs', memberCount: 2, accessible: false, vtt: null, characters: [], npcs: [], joinRule: null },
      { onConfirm: vi.fn() },
    );
    const modal = document.getElementById('room-preview-modal');
    expect(modal.textContent).not.toContain('!opaque:hs');
    expect(modal.textContent).toContain('Private room');
  });

  it('prefers the discovered room name over a raw room ID displayName on confirm', async () => {
    const app = makeApp();
    await confirmAndEnterRoom(app, '!room:hs', '!room:hs');
    document.getElementById('room-preview-modal').querySelector('[data-confirm]').click();
    expect(enterRoom).toHaveBeenCalledWith(app, '!room:hs', 'A Room', false, []);
  });
});

describe('room preview copy', () => {
  const base = { roomId: '!r:hs', name: 'Table', memberCount: 3, accessible: true, vtt: null, characters: [], npcs: [] };
  const previewText = (overrides) => {
    document.body.innerHTML = '';
    showRoomPreview({ ...base, ...overrides }, { onConfirm: vi.fn() });
    return document.getElementById('room-preview-modal').textContent;
  };

  it('labels each join rule in plain words', () => {
    expect(previewText({ joinRule: 'knock' })).toContain('GM approves requests');
    expect(previewText({ joinRule: 'invite' })).toContain('Invite only');
  });

  it('drops the visibility label when the join rule is unreadable', () => {
    const text = previewText({ joinRule: null, accessible: false });
    expect(text).not.toMatch(/unknown visibility/i);
    expect(text).toContain('3 members');
  });

  it('says a missing room was not found without server jargon', () => {
    const text = previewText({ joinRule: null, accessible: false, notFound: true, memberCount: 0 });
    expect(text).toMatch(/campaign was not found.*ask your GM/i);
    expect(text).not.toMatch(/homeserver|ID\/alias/i);
  });
});

describe('resumeRoom', () => {
  it('opens a room the user already joined without the Confirm join modal', async () => {
    const app = makeApp();
    app.auth.client.getJoinedRooms = vi.fn(async () => ['!room:hs']);
    await resumeRoom(app, '!room:hs', 'A Room');

    expect(document.getElementById('room-preview-modal')).toBeNull();
    expect(enterRoom).toHaveBeenCalledWith(app, '!room:hs', 'A Room');
  });

  it('still previews a room the user has left', async () => {
    const app = makeApp();
    app.auth.client.getJoinedRooms = vi.fn(async () => ['!other:hs']);
    await resumeRoom(app, '!room:hs', 'A Room');

    expect(document.getElementById('room-preview-modal')).toBeTruthy();
    expect(enterRoom).not.toHaveBeenCalled();
  });

  it('previews when the joined-rooms lookup fails', async () => {
    const app = makeApp();
    app.auth.client.getJoinedRooms = vi.fn(async () => { throw new Error('offline'); });
    await resumeRoom(app, '!room:hs', 'A Room');

    expect(document.getElementById('room-preview-modal')).toBeTruthy();
  });
});
