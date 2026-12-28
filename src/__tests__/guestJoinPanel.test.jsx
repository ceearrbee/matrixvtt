/**
 * Invite-link sign-in screen offers "Join as a guest" with a name
 * field and the plain-words warning. A refusal shows the fallback
 * message and leaves the sign-in options in place.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h, render } from 'preact';
import { AuthScreen } from '../standalone/AuthScreen.jsx';
import { savePendingInvite } from '../standalone/pending-invite.js';

function makeApp() {
  return /** @type {any} */ ({
    resolvedHs: null,
    setLoginError: vi.fn(),
    completeLogin: vi.fn(),
    getAuthErrorMessage: (err) => err?.message || 'failed',
    MatrixClient: Object.assign(function () {}, {
      discoverHomeserver: vi.fn().mockResolvedValue('https://matrix-client.example.org'),
      getLoginFlows: vi.fn().mockResolvedValue([{ type: 'm.login.password' }]),
      register: vi.fn().mockResolvedValue({ done: false, uia: { session: 's', flows: [{ stages: ['m.login.dummy'] }] } }),
      registerGuest: vi.fn().mockResolvedValue({ access_token: 'g', user_id: '@g:example.org' }),
    }),
  });
}

let root;
function mount(app, invited, guests = invited) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(AuthScreen, { app, onLogin: vi.fn(), invited, guests }), root);
}
const flush = async () => {
  await new Promise((r) => setTimeout(r, 20));
  await Promise.resolve();
};
const submitName = async (name) => {
  const input = root.querySelector('#guest-name');
  input.value = name;
  root.querySelector('#guest-join-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await flush();
};

afterEach(() => {
  render(null, root);
  root.remove();
  localStorage.clear();
});

describe('guest join on the invite screen', () => {
  it('is offered with the warning when an invite is parked', async () => {
    savePendingInvite({ target: '#game:example.org', via: [] });
    mount(makeApp(), true);
    await flush();
    expect(root.querySelector('#guest-join')).toBeTruthy();
    expect(root.querySelector('#guest-join-warning').textContent).toMatch(/lose it/);
    expect(root.querySelector('#guest-join-warning').textContent).toMatch(/cannot upload images/);
  });

  it('is not offered when the link does not say guests may come', async () => {
    savePendingInvite({ target: '#game:example.org', via: [] });
    mount(makeApp(), true, false);
    await flush();
    expect(root.querySelector('#guest-join')).toBeNull();
  });

  it('is not offered on a plain sign-in screen', async () => {
    mount(makeApp(), false);
    await flush();
    expect(root.querySelector('#guest-join')).toBeNull();
  });

  it('registers a guest and completes the login', async () => {
    savePendingInvite({ target: '#game:example.org', via: [] });
    const app = makeApp();
    mount(app, true);
    await flush();
    await submitName('Ana');
    expect(app.MatrixClient.registerGuest).toHaveBeenCalledWith('https://matrix-client.example.org', 'Ana');
    expect(app.completeLogin).toHaveBeenCalledWith(expect.objectContaining({ guest: true, displayName: 'Ana' }));
  });

  it('asks for a name before contacting the server', async () => {
    savePendingInvite({ target: '#game:example.org', via: [] });
    const app = makeApp();
    mount(app, true);
    await flush();
    await submitName('   ');
    expect(root.querySelector('#guest-join-error').textContent).toMatch(/name/i);
    expect(app.MatrixClient.registerGuest).not.toHaveBeenCalled();
  });

  it('explains a refusal and keeps the sign-in options', async () => {
    savePendingInvite({ target: '#game:matrix.org', via: [] });
    const app = makeApp();
    app.MatrixClient.registerGuest.mockRejectedValue({ errcode: 'M_GUEST_ACCESS_FORBIDDEN' });
    mount(app, true);
    await flush();
    await submitName('Ana');
    expect(root.querySelector('#guest-join-error').textContent).toMatch(/does not allow guests/);
    expect(app.completeLogin).not.toHaveBeenCalled();
    expect(root.querySelector('#show-register-btn')).toBeTruthy();
  });
});
