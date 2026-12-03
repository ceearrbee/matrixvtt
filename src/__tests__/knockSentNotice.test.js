// A sent join request moves the player to a waiting view that names the
// room, not to an error. A refused one explains itself in plain words.
import { describe, it, expect, vi } from 'vitest';

vi.mock('../standalone/KnockDialog.jsx', () => ({
  promptKnock: vi.fn(async () => ({ ok: true, reason: 'Ana from Tuesday' })),
}));

import { enterRoom } from '../standalone/session.js';

function makeApp({ knockRoom }) {
  const messages = {};
  return {
    messages,
    appLog: { add: vi.fn() },
    showScreen: vi.fn(),
    setError: (id, msg) => { messages[id] = msg; },
    auth: {
      client: {
        getJoinedRooms: async () => [],
        joinRoom: async () => { throw Object.assign(new Error('forbidden'), { errcode: 'M_FORBIDDEN' }); },
        knockRoom,
      },
    },
  };
}

describe('join request outcome', () => {
  it('moves a sent request to the waiting view, not an error', async () => {
    const app = makeApp({ knockRoom: vi.fn(async () => '!r:hs') });
    await enterRoom(app, '!r:hs', 'Lich Campaign');
    expect(app.auth.client.knockRoom).toHaveBeenCalledWith('!r:hs', 'Ana from Tuesday');
    expect(app.messages['discovery-error'] ?? '').toBe('');
    expect(app.showScreen).toHaveBeenCalledWith('knock-wait');
    expect(app.showScreen).not.toHaveBeenCalledWith('discovery');
    expect(app.knockedRoom).toEqual({ roomId: '!r:hs', name: 'Lich Campaign', target: '!r:hs' });
  });

  it('remembers the alias the player used and the room id the homeserver resolved', async () => {
    const app = makeApp({ knockRoom: vi.fn(async () => '!real:hs') });
    await enterRoom(app, '#lich:hs', '#lich:hs');
    expect(app.knockedRoom).toEqual({ roomId: '!real:hs', name: '#lich:hs', target: '#lich:hs' });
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
