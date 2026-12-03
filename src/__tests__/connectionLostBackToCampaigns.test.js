// When a room keeps failing to load, Connection Lost offers a way back to the
// campaign list that forgets the room, so the next load does not retry it.
import { describe, it, expect, vi } from 'vitest';
import { enterRoom } from '../standalone/session.js';
import { saveActiveRoom, loadActiveRoom } from '../standalone/sessionStore.js';

describe('Connection Lost from a failed room join', () => {
  it('Back to campaigns forgets the room and reloads', async () => {
    saveActiveRoom({ roomId: '!r:hs', roomName: 'Lich' });
    document.body.innerHTML = '<div id="app"></div>';
    const reload = vi.fn();
    const app = {
      doc: document,
      win: { location: { reload } },
      appLog: { add: vi.fn() },
      auth: { client: { getJoinedRooms: async () => { throw new TypeError('fetch failed'); } } },
    };
    await enterRoom(app, '!r:hs', 'Lich');
    const back = [...document.querySelectorAll('#app button')].find((b) => b.textContent === 'Back to campaigns');
    back.click();
    expect(loadActiveRoom()).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
