/**
 * The landing page tells a first-time visitor what the app needs, and a
 * visitor with no invite sees Create account as prominently as Sign in.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h, render } from 'preact';
import { AuthScreen } from '../standalone/AuthScreen.jsx';
import { StandaloneShell } from '../standalone/StandaloneShell.jsx';

const PASSWORD_ONLY = [{ type: 'm.login.password' }];
const SSO_ONLY = [{ type: 'm.login.sso' }];

function makeApp(flows = PASSWORD_ONLY) {
  return /** @type {any} */ ({
    resolvedHs: null,
    auth: null,
    appLog: { add: () => {} },
    showScreen: () => {},
    loadDiscovery: () => {},
    enterRoom: () => {},
    setLoginError: vi.fn(),
    getAuthErrorMessage: (err) => err?.message || 'failed',
    startSSOLogin: vi.fn(),
    MatrixClient: Object.assign(function () {}, {
      discoverHomeserver: vi.fn().mockResolvedValue('https://matrix.org'),
      getLoginFlows: vi.fn().mockResolvedValue(flows),
      login: vi.fn(),
      loginWithToken: vi.fn(),
    }),
  });
}

let root;
function mount(vnode) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(vnode, root);
  return root;
}

const flush = async () => {
  await new Promise((r) => setTimeout(r, 20));
  await Promise.resolve();
};

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = null;
  }
});

describe('tagline', () => {
  it('says it runs in the browser with no download and no server', async () => {
    mount(h(StandaloneShell, { app: makeApp() }));
    await flush();
    const text = root.querySelector('.standalone-tagline').textContent;
    expect(text).toMatch(/in your browser/i);
    expect(text).toMatch(/no download/i);
    expect(text).toMatch(/no server/i);
  });

  it('says a free Matrix account works', async () => {
    mount(h(StandaloneShell, { app: makeApp() }));
    await flush();
    expect(root.querySelector('.standalone-tagline').textContent).toMatch(/free Matrix account/i);
  });
});

describe('Create account prominence', () => {
  it('is a primary button next to Sign in for a visitor with no invite', async () => {
    mount(h(AuthScreen, { app: makeApp(), onLogin: vi.fn() }));
    await flush();
    const create = root.querySelector('#show-register-btn');
    const signIn = root.querySelector('#login-form button[type="submit"]');
    expect(signIn.classList.contains('btn-primary')).toBe(true);
    expect(create.classList.contains('btn-primary')).toBe(true);
  });

  it('stays secondary under the sign-in button for an invited visitor', async () => {
    mount(h(AuthScreen, { app: makeApp(), onLogin: vi.fn(), invited: true }));
    await flush();
    const create = root.querySelector('#show-register-btn');
    expect(create.classList.contains('btn-primary')).toBe(false);
  });

  it('stays secondary on an SSO-only server, where Sign in with SSO is the primary button', async () => {
    mount(h(AuthScreen, { app: makeApp(SSO_ONLY), onLogin: vi.fn() }));
    await flush();
    expect(root.querySelector('#sso-btn').classList.contains('btn-primary')).toBe(true);
    expect(root.querySelector('#show-register-btn').classList.contains('btn-primary')).toBe(false);
  });

  it('names both choices in the heading when there is no invite', async () => {
    mount(h(AuthScreen, { app: makeApp(), onLogin: vi.fn() }));
    await flush();
    expect(root.querySelector('.auth-heading').textContent).toMatch(/sign in or create/i);
  });
});
