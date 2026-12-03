/**
 * Join, Resume and the card Join button open a modal after an async
 * lookup. Until it lands the button is disabled and reads "Opening…",
 * so a second click cannot start a second lookup.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, h } from 'preact';
import { act } from 'preact/test-utils';
import { renderActiveList, renderRecentList } from '../standalone/DiscoveryCards.jsx';
import { DiscoveryScreen } from '../standalone/DiscoveryScreen.jsx';
import { confirmAndEnterRoom } from '../standalone/discovery/room-preview.js';

vi.mock('../standalone/discovery/room-preview.js', () => ({
  confirmAndEnterRoom: vi.fn(),
}));

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

const click = (el) => act(() => { el.click(); });
const room = { id: '!a:hs', name: 'Camp', vttState: { name: 'Camp', system: 'dnd5e' } };
const session = { userId: '@me:hs', roomId: '!a:hs', roomName: 'Camp', lastUsed: Date.now() };

let container;
beforeEach(() => {
  document.body.innerHTML = '<div id="list"></div>';
  container = document.getElementById('list');
  vi.mocked(confirmAndEnterRoom).mockReset();
});
afterEach(() => { render(null, container); });

describe.each([
  ['card Join', '.room-join', 'Join', (handler) =>
    act(() => renderActiveList(container, [room], { join: handler, leave: vi.fn() }))],
  ['Resume', '.recent-resume', 'Resume', (handler) =>
    act(() => renderRecentList(container, [session], { resume: handler, remove: vi.fn() }))],
])('%s button', (_name, selector, label, mount) => {
  it('is disabled and reads Opening… while the action is in flight', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    mount(handler);

    click(container.querySelector(selector));
    const busy = container.querySelector(selector);
    expect(busy.disabled).toBe(true);
    expect(busy.textContent).toBe('Opening…');

    await act(async () => { gate.resolve(); await gate.promise; });
    const idle = container.querySelector(selector);
    expect(idle.disabled).toBe(false);
    expect(idle.textContent).toBe(label);
  });

  it('runs the action once when clicked twice in a row', async () => {
    const gate = deferred();
    const handler = vi.fn(() => gate.promise);
    mount(handler);

    const btn = container.querySelector(selector);
    click(btn);
    click(btn);
    expect(handler).toHaveBeenCalledTimes(1);

    await act(async () => { gate.resolve(); await gate.promise; });
  });
});

describe.each([
  ['card Join', '.room-join', 'Join', (handlers) =>
    act(() => renderActiveList(container, [room], { leave: vi.fn(), ...handlers }))],
  ['Resume', '.recent-resume', 'Resume', (handlers) =>
    act(() => renderRecentList(container, [session], { remove: vi.fn(), ...handlers }))],
])('%s button when the action rejects', (_name, selector, label, mount) => {
  const handlerKey = selector === '.room-join' ? 'join' : 'resume';

  it('reports the error, re-enables the button and leaves nothing unhandled', async () => {
    const boom = new Error('lookup failed');
    const error = vi.fn();
    mount({ [handlerKey]: vi.fn().mockRejectedValue(boom), error });

    await act(async () => { container.querySelector(selector).click(); });
    await act(async () => {});

    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(boom);
    const idle = container.querySelector(selector);
    expect(idle.disabled).toBe(false);
    expect(idle.textContent).toBe(label);
  });
});

describe('Join field button when the room cannot be opened', () => {
  it('shows the error in the discovery error area and re-enables the button', async () => {
    vi.mocked(confirmAndEnterRoom).mockRejectedValue(new Error('network down'));
    const app = /** @type {any} */ ({ setError: vi.fn(), appLog: { add: vi.fn() } });
    render(h(DiscoveryScreen, { app }), container);

    const input = container.querySelector('#new-session-input');
    await act(() => {
      input.value = '!abc:server.org';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { container.querySelector('#new-session-btn').click(); });
    await act(async () => {});

    expect(app.setError).toHaveBeenCalledWith('discovery-error', expect.stringContaining('Could not open the campaign'));
    const btn = container.querySelector('#new-session-btn');
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).toBe('Join');
  });
});

describe('Join field button', () => {
  it('is disabled and reads Opening… until the preview is ready', async () => {
    const gate = deferred();
    vi.mocked(confirmAndEnterRoom).mockReturnValue(gate.promise);
    const app = /** @type {any} */ ({ setError: vi.fn(), appLog: { add: vi.fn() } });
    render(h(DiscoveryScreen, { app }), container);

    const input = container.querySelector('#new-session-input');
    await act(() => {
      input.value = '!abc:server.org';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const btn = container.querySelector('#new-session-btn');
    click(btn);
    click(btn);

    expect(confirmAndEnterRoom).toHaveBeenCalledTimes(1);
    expect(container.querySelector('#new-session-btn').disabled).toBe(true);
    expect(container.querySelector('#new-session-btn').textContent).toBe('Opening…');

    await act(async () => { gate.resolve(); await gate.promise; });
    expect(container.querySelector('#new-session-btn').textContent).toBe('Join');
  });
});
