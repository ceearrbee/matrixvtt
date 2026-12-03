/**
 * The campaigns page leads with what a returning player needs: invites,
 * then recent campaigns, then the join field. Creating a campaign is a
 * rarer job, so it folds under "Start a new campaign" once the user has
 * a room, and stays open for a brand-new account. The join field says
 * what it takes in plain words with one example.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/preact';
import { h } from 'preact';
import { DiscoveryScreen } from '../standalone/DiscoveryScreen.jsx';
import { hasRoomsSignal } from '../standalone/discovery/has-rooms.js';
import { renderRecentSessions, renderActiveSessions } from '../standalone/discovery/render.js';
import { upsertRecentSession } from '../standalone/sessionStore.js';

vi.mock('../standalone/discovery/room-preview.js', () => ({
  confirmAndEnterRoom: vi.fn(),
  resumeRoom: vi.fn(),
}));

const app = () => /** @type {any} */ ({ setError: vi.fn(), appLog: { add: vi.fn() } });
const before = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => {
  cleanup();
  hasRoomsSignal.value = false;
  localStorage.clear();
});

describe('section order', () => {
  it('runs Invites, Recent, Join, Create', () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const invites = container.querySelector('#invites-heading');
    const recent = container.querySelector('#recent-heading');
    const join = [...container.querySelectorAll('.section-heading')].find((e) => e.textContent === 'Join a campaign');
    const create = container.querySelector('.discovery-create');
    expect(before(invites, recent)).toBe(true);
    expect(before(recent, join)).toBe(true);
    expect(before(join, create)).toBe(true);
  });
});

describe('Start a new campaign fold', () => {
  const details = (container) => /** @type {HTMLDetailsElement} */ (container.querySelector('details.discovery-create'));

  it('wraps the create form under a summary of that name', () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const d = details(container);
    expect(d.querySelector('summary').textContent).toBe('Start a new campaign');
    expect(d.querySelector('#create-room-input')).not.toBeNull();
    expect(d.querySelector('#create-room-btn')).not.toBeNull();
    expect(d.querySelector('#create-error')).not.toBeNull();
  });

  it('is open for a user with no rooms', () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    expect(details(container).open).toBe(true);
  });

  it('is collapsed once the user has a room', () => {
    hasRoomsSignal.value = true;
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    expect(details(container).open).toBe(false);
  });

  it('opens again when the last recent campaign goes', async () => {
    hasRoomsSignal.value = true;
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    expect(details(container).open).toBe(false);
    const doc = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: { userId: '@u:hs' } });
    renderRecentSessions(doc, [], []);
    await waitFor(() => expect(details(container).open).toBe(true));
  });

  it('starts collapsed for a user whose browser holds a recent campaign', () => {
    upsertRecentSession({ homeserver: 'https://hs', userId: '@u:hs', displayName: 'U', roomId: '!r:hs', roomName: 'Camp' });
    const { container } = render(h(DiscoveryScreen, { app: { ...app(), auth: { userId: '@u:hs' } } }));
    expect(details(container).open).toBe(false);
  });

  it('counts a chat room that holds no campaign as no campaign', () => {
    const doc = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: {} });
    renderActiveSessions(doc, 2, [{ id: '!a:hs', name: 'Chat', vttState: null }, { id: '!b:hs', name: 'Pending', vttState: { pending_setup: true } }]);
    expect(hasRoomsSignal.value).toBe(false);
    renderActiveSessions(doc, 2, [{ id: '!c:hs', name: 'Camp', vttState: { name: 'Camp', system: 'dnd5e' } }]);
    expect(hasRoomsSignal.value).toBe(true);
  });

  it('keeps a scan that finds only chat rooms from collapsing the fold', async () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const doc = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: {} });
    renderActiveSessions(doc, 3, [{ id: '!a:hs', name: 'Chat', vttState: null }]);
    await new Promise((r) => setTimeout(r, 0));
    expect(details(container).open).toBe(true);
  });

  it('stays open while the user types when the scan finds a campaign', async () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const input = /** @type {HTMLInputElement} */ (container.querySelector('#create-room-input'));
    fireEvent.input(input, { target: { value: 'Lost Mines' } });
    const doc = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: { userId: '@u:hs' } });
    const camp = { id: '!c:hs', name: 'Camp', vttState: { name: 'Camp', system: 'dnd5e' } };
    renderRecentSessions(doc, [{ roomId: '!c:hs', roomName: 'Camp', userId: '@u:hs' }], [camp]);
    renderActiveSessions(doc, 1, [camp]);
    await new Promise((r) => setTimeout(r, 0));
    expect(hasRoomsSignal.value).toBe(true);
    expect(details(container).open).toBe(true);
    expect(input.value).toBe('Lost Mines');
  });

  it('lets the user close it, and a later scan does not reopen it', async () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const d = details(container);
    expect(d.open).toBe(true);
    d.open = false;
    fireEvent(d, new Event('toggle'));
    const doc = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: {} });
    renderActiveSessions(doc, 1, [{ id: '!c:hs', name: 'Camp', vttState: { name: 'Camp', system: 'dnd5e' } }]);
    await new Promise((r) => setTimeout(r, 0));
    expect(hasRoomsSignal.value).toBe(true);
    expect(details(container).open).toBe(false);
  });
});

describe('Join field', () => {
  it('has a visible label, "Room link or address"', () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const label = container.querySelector('label[for="new-session-input"]');
    expect(label.textContent).toBe('Room link or address');
    expect(label.className).not.toMatch(/sr-only/);
  });

  it('gives one example in a visible help line wired to the input', () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const input = container.querySelector('#new-session-input');
    const help = container.querySelector(`#${input.getAttribute('aria-describedby')}`);
    expect(help.className).toMatch(/form-hint/);
    expect(help.textContent).toMatch(/#\w+:[\w.]+/);
  });

  it('says "link or address", never "room ID" or "alias"', () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const copy = `${container.textContent} ${container.querySelector('#new-session-input').getAttribute('placeholder')}`;
    expect(copy).not.toMatch(/room id|alias/i);
  });
});

describe('other rooms toggle', () => {
  it('reads "Show other rooms" with a count, not "Show all joined rooms"', () => {
    document.body.innerHTML = `
      <div id="active-list"></div><p id="active-empty"></p>
      <button id="other-rooms-toggle" type="button"></button><div id="other-list"></div>`;
    const doc = /** @type {any} */ ({ doc: document, appLog: { add: vi.fn() }, auth: {} });
    renderActiveSessions(doc, 1, [{ id: '!b:hs', name: 'Chat', vttState: null }]);
    const toggle = document.getElementById('other-rooms-toggle');
    expect(toggle.textContent).toBe('Show other rooms (1)');
    toggle.click();
    expect(document.getElementById('other-rooms-toggle').textContent).toBe('Hide other rooms (1)');
    expect(document.getElementById('active-empty').textContent).not.toMatch(/joined rooms/i);
  });
});
