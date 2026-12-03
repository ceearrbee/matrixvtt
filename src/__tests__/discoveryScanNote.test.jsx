/**
 * When the room scan covers only the most recent rooms, the note says
 * so as a status in the notice area. It is not a failure, so it must
 * not use the red error box, and it points to the Join field in plain
 * words.
 */
import { describe, it, expect } from 'vitest';
import { h, render } from 'preact';
import { StandaloneApp } from '../standalone/bootstrap.js';
import { DiscoveryScreen } from '../standalone/DiscoveryScreen.jsx';

describe('partial room scan note', () => {
  it('goes to the notice area and points to Join a campaign', async () => {
    const roomIds = Array.from({ length: 205 }, (_, i) => `!r${String(i).padStart(3, '0')}:hs`);
    const client = {
      getJoinedRooms: async () => roomIds,
      getInvitedRooms: async () => [],
      getRoomName: async () => 'Room',
      getVttState: async () => null,
      getStateEventContent: async () => null,
      sync: () => new Promise(() => {}),
    };
    const app = new StandaloneApp({ doc: document, win: window, container: document.createElement('div') });
    app.auth = { client, userId: '@u:hs', displayName: 'U' };
    const host = document.createElement('div');
    document.body.appendChild(host);
    render(h(DiscoveryScreen, { app }), host);

    await app.loadDiscovery();
    app.inviteAbort?.abort();

    const notice = document.getElementById('discovery-notice');
    expect(notice.textContent).toMatch(/200 most recent rooms/);
    expect(notice.textContent).toContain('Join a campaign');
    expect(notice.textContent).not.toMatch(/room ID/);
    expect(notice.classList.contains('visible')).toBe(true);
    expect(document.getElementById('discovery-error').textContent).toBe('');

    render(null, host);
    host.remove();
  });
});
