/**
 * Shell-level OIDC session rules: sign-out revokes the refresh token,
 * and a login that is not OIDC drops any earlier OIDC refresher.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h, render } from 'preact';
import { StandaloneShell } from '../standalone/StandaloneShell.jsx';
import { saveAuthSession, loadAuthSession } from '../standalone/sessionStore.js';
import { activateTokenRefresher, getActiveRefresher, setActiveRefresher } from '../client/token-refresh.js';

const OIDC = {
  clientId: 'cid', issuer: 'https://account.example/', tokenEndpoint: 'https://account.example/token',
  revocationEndpoint: 'https://account.example/revoke', refreshToken: 'rt-0',
};
const STORED = {
  homeserver: 'https://matrix.example', accessToken: 'at-0', userId: '@ana:matrix.example',
  displayName: 'Ana', oidc: OIDC,
};

function mountShell() {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const MatrixClient = /** @type {any} */ (vi.fn(function (opts) {
    Object.assign(this, opts);
    this.logout = vi.fn().mockResolvedValue(undefined);
  }));
  MatrixClient.deleteStoreData = vi.fn().mockResolvedValue(undefined);
  const app = /** @type {any} */ ({
    auth: null,
    appLog: { add: () => {} },
    loadDiscovery: vi.fn().mockResolvedValue(undefined),
    enterRoom: vi.fn(),
    MatrixClient,
  });
  render(h(StandaloneShell, { app }), root);
  return { root, app };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  document.body.innerHTML = '';
  setActiveRefresher(null);
  vi.restoreAllMocks();
});

describe('sign-out of an OIDC session', () => {
  it('revokes the refresh token on the server, then clears the stored session', async () => {
    saveAuthSession(STORED);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ ({ ok: true }));
    const { root } = mountShell();
    await vi.waitFor(() => expect(root.querySelector('#signout-btn')).toBeTruthy());

    root.querySelector('#signout-btn').click();

    await vi.waitFor(() => expect(loadAuthSession()).toBeNull());
    const revoke = fetchSpy.mock.calls.find(([url]) => url === OIDC.revocationEndpoint);
    expect(revoke).toBeTruthy();
    expect(revoke[1].body.get('token')).toBe('rt-0');
    expect(revoke[1].body.get('token_type_hint')).toBe('refresh_token');
    expect(revoke[1].body.get('client_id')).toBe('cid');
    expect(getActiveRefresher()).toBeNull();
  });

  it('still signs out when the revocation request fails', async () => {
    saveAuthSession(STORED);
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const { root } = mountShell();
    await vi.waitFor(() => expect(root.querySelector('#signout-btn')).toBeTruthy());
    root.querySelector('#signout-btn').click();
    await vi.waitFor(() => expect(loadAuthSession()).toBeNull());
  });
});

describe('a login that is not OIDC', () => {
  it('drops an earlier OIDC refresher', async () => {
    const { root, app } = mountShell();
    await vi.waitFor(() => expect(root.querySelector('#login-form')).toBeTruthy());
    activateTokenRefresher({ userId: '@old:matrix.example', accessToken: 'at-old', oidc: OIDC });
    expect(getActiveRefresher()).not.toBeNull();

    app.completeLogin({
      homeserver: 'https://matrix.example', accessToken: 'pw-tok', userId: '@pw:matrix.example',
      displayName: 'Pw', client: {},
    });

    await vi.waitFor(() => expect(getActiveRefresher()).toBeNull());
  });

  it('keeps the refresher for an OIDC login', async () => {
    const { root, app } = mountShell();
    await vi.waitFor(() => expect(root.querySelector('#login-form')).toBeTruthy());
    activateTokenRefresher({ userId: '@ana:matrix.example', accessToken: 'at-0', oidc: OIDC });

    app.completeLogin({ ...STORED, client: {} });

    await vi.waitFor(() => expect(loadAuthSession()).not.toBeNull());
    expect(getActiveRefresher()).not.toBeNull();
  });
});
