/**
 * Accepting a pending invite (e.g. after a knock is approved) enters
 * the room directly instead of showing a second preview modal.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../standalone/session.js', () => ({
  enterRoom: vi.fn(async () => {}),
}));

import { renderPendingInvites } from '../standalone/discovery/render.js';
import { enterRoom } from '../standalone/session.js';

describe('renderPendingInvites', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="invites-heading" style="display:none"></div>
      <div id="invites-list"></div>
    `;
    vi.mocked(enterRoom).mockClear();
  });

  it('enters the room directly on Accept without a second preview modal', async () => {
    const app = /** @type {any} */ ({
      doc: document,
      appLog: { add: vi.fn() },
      setError: vi.fn(),
      loadDiscovery: vi.fn(),
    });
    const client = /** @type {any} */ ({
      getInvitedRooms: vi.fn(async () => [
        { roomId: '!approved:hs', name: 'Tuesday Campaign', inviter: '@gm:hs' },
      ]),
      leaveRoom: vi.fn(),
    });

    await renderPendingInvites(app, client);
    const acceptBtn = document.querySelector('.invite-accept');
    expect(acceptBtn).toBeTruthy();

    /** @type {HTMLButtonElement} */ (acceptBtn).click();
    await new Promise((r) => setTimeout(r, 0));

    expect(document.getElementById('room-preview-modal')).toBeNull();
    expect(enterRoom).toHaveBeenCalledWith(app, '!approved:hs', 'Tuesday Campaign');
  });

  // Synapse caches identical /sync replies, so the refetched list can miss an invite the watch just saw.
  it('lists the invites the watch brought when the refetched list is stale', async () => {
    const app = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, setError: vi.fn(), loadDiscovery: vi.fn() });
    const client = /** @type {any} */ ({ getInvitedRooms: vi.fn(async () => []), leaveRoom: vi.fn() });
    await renderPendingInvites(app, client, [{ roomId: '!new:hs', name: 'Friday Campaign', inviter: '@gm:hs' }]);
    expect(document.getElementById('invites-list').textContent).toContain('Friday Campaign');
    expect(document.getElementById('invites-heading').style.display).toBe('');
  });
});
