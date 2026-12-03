/**
 * AuthScreen on a server that advertises OIDC (MAS, e.g. matrix.org):
 * the password fields give way to Sign in and Create account, and each
 * starts the redirect. Servers without OIDC keep the password and UIA path.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h, render } from 'preact';
import { AuthScreen } from '../standalone/AuthScreen.jsx';

const META = { issuer: 'https://account.example/', canCreate: true };

function makeApp({ meta = META } = {}) {
  return /** @type {any} */ ({
    resolvedHs: null,
    setLoginError: vi.fn(),
    getAuthErrorMessage: (err) => err?.message || 'failed',
    startSSOLogin: vi.fn(),
    location: { origin: 'https://site.test', href: '' },
    MatrixClient: Object.assign(function () {}, {
      discoverHomeserver: vi.fn().mockResolvedValue('https://matrix.example'),
      getLoginFlows: vi.fn().mockResolvedValue([{ type: 'm.login.sso' }, { type: 'm.login.password' }]),
      getOidcMetadata: vi.fn().mockResolvedValue(meta),
      beginOidcAuth: vi.fn().mockResolvedValue('https://account.example/authorize'),
      register: vi.fn().mockResolvedValue({
        done: false, uia: { session: 's', flows: [{ stages: ['m.login.dummy'] }] },
      }),
    }),
  });
}

let root;
function mount(app) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(AuthScreen, { app, onLogin: vi.fn() }), root);
}
const flush = async () => {
  await new Promise((r) => setTimeout(r, 20));
  await Promise.resolve();
};

afterEach(() => {
  render(null, root);
  root.remove();
});

describe('AuthScreen with OIDC', () => {
  it('hides the password form and shows Sign in and Create account', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeTruthy();
    expect(root.querySelector('#show-register-btn').textContent).toBe('Create account');
    expect(root.querySelector('#username').closest('[hidden]')).toBeTruthy();
    expect(root.querySelector('#sso-btn')).toBeNull();
    const submits = [...root.querySelectorAll('button[type="submit"]')].map((b) => b.textContent);
    expect(submits).toEqual(['Sign in with token']);
    expect(app.MatrixClient.register).not.toHaveBeenCalled();
  });

  it('Sign in starts OIDC without the create prompt', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    root.querySelector('#oidc-signin-btn').click();
    await flush();
    expect(app.MatrixClient.beginOidcAuth).toHaveBeenCalledWith(expect.objectContaining({
      homeserver: 'https://matrix.example', metadata: META, create: false,
    }));
    expect(app.location.href).toBe('https://account.example/authorize');
  });

  it('Create account starts OIDC with the create prompt instead of opening the in-app form', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    root.querySelector('#show-register-btn').click();
    await flush();
    expect(app.MatrixClient.beginOidcAuth).toHaveBeenCalledWith(expect.objectContaining({ create: true }));
    expect(root.querySelector('#register-form')).toBeNull();
  });

  it('points the access-token hint at Sign in, not an SSO button that is not shown', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    const form = root.querySelector('#login-form');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    const message = root.querySelector('#login-error').textContent;
    expect(message).toMatch(/use Sign in\./);
    expect(message).not.toMatch(/SSO/);
  });

  it('drops a slow probe for an earlier server when a newer probe finishes first', async () => {
    const app = makeApp();
    let finishSlow;
    app.MatrixClient.getOidcMetadata = vi.fn()
      .mockImplementationOnce(() => Promise.resolve(META))
      .mockImplementationOnce(() => new Promise((r) => { finishSlow = () => r({ issuer: 'https://slow.example/', canCreate: true }); }))
      .mockImplementationOnce(() => Promise.resolve(null));
    mount(app);
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeTruthy();

    const hs = root.querySelector('#hs-url');
    hs.value = 'https://slow.example';
    hs.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    hs.value = 'https://plain.example';
    hs.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeNull();

    finishSlow();
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeNull();
  });

  it('removes the OIDC buttons while a new probe is running', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeTruthy();

    app.MatrixClient.discoverHomeserver = vi.fn(() => new Promise(() => {}));
    const hs = root.querySelector('#hs-url');
    hs.value = 'https://other.example';
    hs.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeNull();
  });

  it('starts OIDC on the server its metadata came from, not whatever app.resolvedHs says now', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    app.resolvedHs = 'https://changed.example';
    root.querySelector('#oidc-signin-btn').click();
    await flush();
    expect(app.MatrixClient.beginOidcAuth).toHaveBeenCalledWith(expect.objectContaining({
      homeserver: 'https://matrix.example', metadata: META,
    }));
  });

  it('keeps the password form and the in-app register panel when the server has no OIDC', async () => {
    const app = makeApp({ meta: null });
    mount(app);
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeNull();
    expect(root.querySelector('#username').closest('[hidden]')).toBeNull();
    root.querySelector('#show-register-btn').click();
    await flush();
    expect(app.MatrixClient.beginOidcAuth).not.toHaveBeenCalled();
  });

  it('falls back to the password form when the OIDC probe throws', async () => {
    const app = makeApp();
    app.MatrixClient.getOidcMetadata.mockRejectedValue(new Error('boom'));
    mount(app);
    await flush();
    expect(root.querySelector('#oidc-signin-btn')).toBeNull();
    expect(root.querySelector('#username').closest('[hidden]')).toBeNull();
  });
});
