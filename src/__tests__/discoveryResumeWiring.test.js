/**
 * The Resume button on a recent campaign goes through resumeRoom, which
 * skips the Confirm join modal for rooms the user already joined.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../standalone/discovery/room-preview.js', () => ({
  confirmAndEnterRoom: vi.fn().mockResolvedValue(undefined),
  resumeRoom: vi.fn().mockResolvedValue(undefined),
}));

import { renderRecentSessions, renderActiveSessions } from '../standalone/discovery/render.js';
import { confirmAndEnterRoom, resumeRoom } from '../standalone/discovery/room-preview.js';

beforeEach(() => {
  document.body.innerHTML = '<div id="recent-list"></div><p id="recent-empty"></p>';
  vi.clearAllMocks();
});

describe('renderRecentSessions resume', () => {
  it('sends Resume through resumeRoom', async () => {
    const app = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: {} });
    renderRecentSessions(app, [
      { userId: '@me:hs', roomId: '!a:hs', roomName: 'Camp', lastUsed: Date.now() },
    ]);
    document.querySelector('.recent-resume').click();

    expect(resumeRoom).toHaveBeenCalledWith(app, '!a:hs', 'Camp');
    expect(confirmAndEnterRoom).not.toHaveBeenCalled();
  });
});

describe('joined room cards skip the Confirm join modal', () => {
  const shell = () => {
    document.body.innerHTML = `
      <div id="active-list"></div><p id="active-empty"></p>
      <button id="other-rooms-toggle" type="button"></button><div id="other-list"></div>`;
    return /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: {} });
  };

  it('sends an Active campaign Join through resumeRoom', () => {
    const app = shell();
    renderActiveSessions(app, 1, [{ id: '!a:hs', name: 'Room A', vttState: { name: 'Camp A', system: 'dnd5e' } }]);
    document.querySelector('#active-list .room-join').click();

    expect(resumeRoom).toHaveBeenCalledWith(app, '!a:hs', 'Camp A');
    expect(confirmAndEnterRoom).not.toHaveBeenCalled();
  });

  it('sends a joined plain room Join through resumeRoom', () => {
    const app = shell();
    renderActiveSessions(app, 1, [{ id: '!b:hs', name: 'Chat Room', vttState: null }]);
    document.getElementById('other-rooms-toggle').click();
    document.querySelector('#other-list .room-join').click();

    expect(resumeRoom).toHaveBeenCalledWith(app, '!b:hs', 'Chat Room');
    expect(confirmAndEnterRoom).not.toHaveBeenCalled();
  });
});
