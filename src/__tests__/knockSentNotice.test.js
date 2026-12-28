// A sent join request moves the player to a waiting view that names the
// room, not to an error. A refused one explains itself in plain words.
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../standalone/KnockDialog.jsx', () => ({
  promptKnock: vi.fn(async () => ({ ok: true, reason: 'Ana from Tuesday' })),
}));

import { enterRoom } from '../standalone/session.js';
import {
  loadKnockedRoom, loadPendingInvite, savePendingInvite,
} from '../standalone/pending-invite.js';

function makeApp({ knockRoom }) {
  const messages = {};
  return {
    messages,
    appLog: { add: vi.fn() },
    showScreen: vi.fn(),
    setError: (id, msg) => { messages[id] = msg; },
    auth: {
      userId: '@me:hs',
      client: {
        getJoinedRooms: async () => [],
        joinRoom: async () => { throw Object.assign(new Error('forbidden'), { errcode: 'M_FORBIDDEN' }); },
        knockRoom,
      },
    },
  };
}

describe('join request outcome', () => {
  beforeEach(() => localStorage.clear());

  it('keeps a sent request over a reload, for this account only, and drops the used link', async () => {
    savePendingInvite({ target: '!r:hs', via: ['hs'] });
    await enterRoom(makeApp({ knockRoom: vi.fn(async () => '!r:hs') }), '!r:hs', 'Lich Campaign', false, ['hs']);
    expect(loadKnockedRoom('@me:hs')).toMatchObject({ roomId: '!r:hs', name: 'Lich Campaign', via: ['hs'] });
    expect(loadKnockedRoom('@other:hs')).toBeNull();
    expect(loadPendingInvite()).toBeNull();
  });

  it('keeps the link after a refused request', async () => {
    savePendingInvite({ target: '!r:hs', via: ['hs'] });
    await enterRoom(makeApp({ knockRoom: vi.fn(async () => { throw new Error('no'); }) }), '!r:hs', 'Lich Campaign');
    expect(loadPendingInvite()).toMatchObject({ target: '!r:hs' });
  });

  it('moves a sent request to the waiting view, not an error', async () => {
    const app = makeApp({ knockRoom: vi.fn(async () => '!r:hs') });
    await enterRoom(app, '!r:hs', 'Lich Campaign');
    expect(app.auth.client.knockRoom).toHaveBeenCalledWith('!r:hs', 'Ana from Tuesday');
    expect(app.messages['discovery-error'] ?? '').toBe('');
    expect(app.showScreen).toHaveBeenCalledWith('knock-wait');
    expect(app.showScreen).not.toHaveBeenCalledWith('discovery');
    expect(app.knockedRoom).toMatchObject({ roomId: '!r:hs', name: 'Lich Campaign', target: '!r:hs' });
  });

  it('remembers the alias the player used and the room id the homeserver resolved', async () => {
    const app = makeApp({ knockRoom: vi.fn(async () => '!real:hs') });
    await enterRoom(app, '#lich:hs', '#lich:hs');
    expect(app.knockedRoom).toMatchObject({ roomId: '!real:hs', name: '#lich:hs', target: '#lich:hs' });
  });

  it('explains a refused request without Matrix terms', async () => {
    const app = makeApp({
      knockRoom: vi.fn(async () => { throw Object.assign(new Error('no'), { errcode: 'M_FORBIDDEN' }); }),
    });
    await enterRoom(app, '!r:hs', 'Lich Campaign');
    expect(app.messages['discovery-error']).toMatch(/invite/);
    expect(app.messages['discovery-error']).not.toMatch(/!r:hs|knock/i);
    expect(app.showScreen).toHaveBeenCalledWith('discovery');
    expect(app.showScreen).not.toHaveBeenCalledWith('knock-wait');
  });
});
