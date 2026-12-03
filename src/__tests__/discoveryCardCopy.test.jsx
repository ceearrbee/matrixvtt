/**
 * Discovery cards and empty states read in the game's own words: the
 * ruleset's display name instead of its slug, and an empty-list line
 * that points to the control that actually starts a campaign in a room.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderActiveSessions } from '../standalone/discovery/render.js';

vi.mock('../standalone/discovery/room-preview.js', () => ({
  confirmAndEnterRoom: vi.fn(),
  resumeRoom: vi.fn(),
}));

function mountShell() {
  document.body.innerHTML = `
    <div id="active-list"></div><p id="active-empty"></p>
    <button id="other-rooms-toggle" type="button"></button><div id="other-list"></div>`;
  return /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: {} });
}

const room = (system) => ({ id: '!a:hs', name: 'Table', vttState: { name: 'Camp', system } });

beforeEach(() => { document.body.innerHTML = ''; });

describe('active campaign card system label', () => {
  it('shows the ruleset display name, not its slug', () => {
    renderActiveSessions(mountShell(), 1, [room('dnd5e')]);
    const meta = document.querySelector('#active-list .room-meta').textContent;
    expect(meta).toContain('5e SRD');
    expect(meta).not.toContain('dnd5e');
  });

  it('says Generic for a room with no system and keeps an unknown custom slug', () => {
    renderActiveSessions(mountShell(), 1, [room(undefined)]);
    expect(document.querySelector('#active-list .room-meta').textContent).toContain('Generic');
    expect(document.querySelector('#active-list .room-meta').textContent).not.toContain('generic');

    renderActiveSessions(mountShell(), 1, [room('homebrew-9')]);
    expect(document.querySelector('#active-list .room-meta').textContent).toContain('homebrew-9');
  });
});

describe('empty active list copy', () => {
  it('sends a user with joined rooms to Show other rooms, not to Create', () => {
    renderActiveSessions(mountShell(), 3, [{ id: '!b:hs', name: 'Chat', vttState: null }]);
    const text = document.getElementById('active-empty').textContent;
    expect(text).toContain('Show other rooms');
    expect(text).not.toMatch(/Create one below to start playing in a room you already have/);
  });

  it('keeps the no-rooms line free of server terms', () => {
    renderActiveSessions(mountShell(), 0, []);
    expect(document.getElementById('active-empty').textContent).not.toMatch(/Matrix/);
  });
});
