/**
 * Each discovery form owns its error area: a bad join link shows under
 * the Join form, a failed create under the Create form, and shared
 * messages sit above both instead of under the Create button.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { h, render } from 'preact';
import { DiscoveryScreen } from '../standalone/DiscoveryScreen.jsx';
import { StandaloneApp } from '../standalone/bootstrap.js';
import { handleCreateRoom } from '../standalone/session.js';

vi.mock('../standalone/discovery/room-preview.js', () => ({
  confirmAndEnterRoom: vi.fn().mockResolvedValue(undefined),
  resumeRoom: vi.fn().mockResolvedValue(undefined),
}));

function mount(app) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  render(h(DiscoveryScreen, { app }), root);
  return root;
}

const followsInDocument = (a, b) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => { document.body.innerHTML = ''; });

describe('discovery error areas', () => {
  it('puts the join error right after the Join form and before the Create form', () => {
    const root = mount({ setError: vi.fn() });
    const joinError = root.querySelector('#join-error');
    expect(joinError).not.toBeNull();
    expect(joinError.getAttribute('role')).toBe('alert');
    expect(followsInDocument(root.querySelector('#new-session-btn'), joinError)).toBe(true);
    expect(followsInDocument(joinError, root.querySelector('#create-room-input'))).toBe(true);
  });

  it('puts the create error after the Create button', () => {
    const root = mount({ setError: vi.fn() });
    const createError = root.querySelector('#create-error');
    expect(createError).not.toBeNull();
    expect(createError.getAttribute('role')).toBe('alert');
    expect(followsInDocument(root.querySelector('#create-room-btn'), createError)).toBe(true);
  });

  it('keeps the shared error and notice above both forms', () => {
    const root = mount({ setError: vi.fn() });
    const joinHeading = [...root.querySelectorAll('.section-heading')]
      .find((el) => el.textContent === 'Join a campaign');
    expect(followsInDocument(root.querySelector('#discovery-error'), joinHeading)).toBe(true);
    expect(followsInDocument(root.querySelector('#discovery-notice'), joinHeading)).toBe(true);
  });
});

describe('create failure', () => {
  it('shows in the create error area, not the shared one', async () => {
    const root = mount({ setError: vi.fn() });
    const setError = vi.fn();
    const app = /** @type {any} */ ({
      doc: document,
      setError,
      appLog: { add: vi.fn() },
      auth: { client: { createRoom: vi.fn().mockRejectedValue(new Error('boom')) } },
    });
    await handleCreateRoom(app);
    expect(setError).toHaveBeenCalledWith('create-error', expect.stringMatching(/^Could not create campaign/));
    expect(setError).not.toHaveBeenCalledWith('discovery-error', expect.anything());
    root.remove();
  });
});

describe('StandaloneApp.setError', () => {
  it('scrolls a new message into view so a shared error is not missed off screen', () => {
    const app = new StandaloneApp({ doc: document, win: window, container: document.createElement('div') });
    const el = document.createElement('div');
    el.id = 'discovery-error';
    el.scrollIntoView = vi.fn();
    document.body.appendChild(el);

    app.setError('discovery-error', 'Could not open it.');
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });

    el.scrollIntoView.mockClear();
    app.setError('discovery-error', '');
    expect(el.scrollIntoView).not.toHaveBeenCalled();
  });
});
