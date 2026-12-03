import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  finishOidcLogin, startOidcLogin, persistRefreshedTokens, expireOidcSession,
  activateOidcSession, endOidcSession,
} from '../standalone/oidc-login.js';
import { saveFlight, saveClientId, loadClientId } from '../client/oidc-helpers.js';
import { getActiveRefresher, setActiveRefresher } from '../client/token-refresh.js';
import { saveAuthSession, loadAuthSession, saveActiveRoom, loadActiveRoom } from '../standalone/sessionStore.js';
import { pendingKey } from '../state/pending-storage.js';
import { STORAGE_KEYS } from '../utils/constants.js';

const FLIGHT = {
  issuer: 'https://account.example/',
  tokenEndpoint: 'https://account.example/token',
  revocationEndpoint: 'https://account.example/revoke',
  state: 'st-1',
};
const CODE = { kind: 'code', code: 'c', state: 'st-1', iss: '' };
const GRANT = {
  homeserver: 'https://matrix.example',
  clientId: 'cid',
  issuer: 'https://account.example/',
  accessToken: 'at-0',
  refreshToken: 'rt-0',
  expiresAt: 123456,
};

function makeApp(grant = GRANT) {
  const MatrixClient = /** @type {any} */ (vi.fn(function (opts) {
    Object.assign(this, opts);
    this.getProfile = vi.fn().mockResolvedValue({ displayname: 'Ana' });
  }));
  MatrixClient.completeOidcAuth = vi.fn().mockResolvedValue(grant);
  MatrixClient.loginWithToken = vi.fn().mockResolvedValue({ access_token: grant.accessToken, user_id: '@ana:matrix.example' });
  MatrixClient.beginOidcAuth = vi.fn().mockResolvedValue('https://account.example/authorize?x=1');
  MatrixClient.deleteStoreData = vi.fn().mockResolvedValue(undefined);
  return {
    MatrixClient,
    location: { origin: 'https://site.test', pathname: '/app.html', href: '' },
    completeLogin: vi.fn(),
    setLoginError: vi.fn(),
    showScreen: vi.fn(),
    matrixVTTClient: { destroy: vi.fn() },
    auth: /** @type {any} */ ({ userId: '@ana:matrix.example' }),
    currentSession: /** @type {any} */ ({ roomId: '!r:x' }),
  };
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => setActiveRefresher(null));

describe('finishOidcLogin', () => {
  it('completes the login with the OIDC record and installs the refresher', async () => {
    saveFlight(FLIGHT);
    const app = makeApp();

    await finishOidcLogin(app, CODE);

    expect(app.MatrixClient.completeOidcAuth).toHaveBeenCalledWith('c', 'st-1');
    const auth = app.completeLogin.mock.calls[0][0];
    expect(auth).toMatchObject({
      homeserver: 'https://matrix.example',
      accessToken: 'at-0',
      userId: '@ana:matrix.example',
      displayName: 'Ana',
      oidc: {
        clientId: 'cid',
        issuer: FLIGHT.issuer,
        tokenEndpoint: FLIGHT.tokenEndpoint,
        revocationEndpoint: FLIGHT.revocationEndpoint,
        refreshToken: 'rt-0',
        expiresAt: 123456,
      },
    });
    expect(getActiveRefresher()?.refreshToken()).toBe('rt-0');
    expect(getActiveRefresher()?.userId).toBe('@ana:matrix.example');
    expect(app.setLoginError).not.toHaveBeenCalled();
  });

  it('hands the shell the refresher\'s current tokens when they rotated before the first save', async () => {
    saveFlight(FLIGHT);
    const app = makeApp();
    app.MatrixClient.mockImplementation(function (opts) {
      Object.assign(this, opts);
      this.getProfile = vi.fn(async () => {
        // A refresh lands while the profile loads, before anything is saved.
        await getActiveRefresher().refresh('rt-0');
        return { displayname: 'Ana' };
      });
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ ({
      ok: true, status: 200, json: async () => ({ access_token: 'at-1', refresh_token: 'rt-1', expires_in: 300 }),
    }));

    await finishOidcLogin(app, CODE);
    fetchSpy.mockRestore();

    const auth = app.completeLogin.mock.calls[0][0];
    expect(auth.accessToken).toBe('at-1');
    expect(auth.oidc.refreshToken).toBe('rt-1');
  });

  it('refuses a callback when this tab started no sign-in', async () => {
    const app = makeApp();
    await finishOidcLogin(app, CODE);
    expect(app.MatrixClient.completeOidcAuth).not.toHaveBeenCalled();
    expect(app.completeLogin).not.toHaveBeenCalled();
    expect(app.showScreen).toHaveBeenCalledWith('login');
    expect(app.setLoginError).toHaveBeenCalled();
  });

  it('refuses a callback whose state differs from the one sent, without exchanging the code', async () => {
    saveFlight(FLIGHT);
    const app = makeApp();
    sessionStorage.setItem('mx_oidc_forged', 'pkce');
    await finishOidcLogin(app, { ...CODE, state: 'forged' });
    expect(app.MatrixClient.completeOidcAuth).not.toHaveBeenCalled();
    expect(app.completeLogin).not.toHaveBeenCalled();
    expect(app.setLoginError.mock.calls[0][0]).toMatch(/does not match/);
    expect(sessionStorage.getItem('mx_oidc_forged')).toBeNull();
  });

  it('refuses a callback whose iss names another issuer', async () => {
    saveFlight(FLIGHT);
    const app = makeApp();
    await finishOidcLogin(app, { ...CODE, iss: 'https://evil.example/' });
    expect(app.MatrixClient.completeOidcAuth).not.toHaveBeenCalled();
    expect(app.setLoginError.mock.calls[0][0]).toMatch(/different server/);
  });

  it('refuses a grant with no refresh token, since the session would die in minutes', async () => {
    saveFlight(FLIGHT);
    const app = makeApp({ ...GRANT, refreshToken: undefined });
    await finishOidcLogin(app, CODE);
    expect(app.completeLogin).not.toHaveBeenCalled();
    expect(getActiveRefresher()).toBeNull();
  });

  it('shows a cancelled sign-in on the login screen and removes the SDK state entry', async () => {
    saveFlight(FLIGHT);
    sessionStorage.setItem('mx_oidc_st-1', 'pkce');
    const app = makeApp();
    await finishOidcLogin(app, { kind: 'error', error: 'access_denied', description: '', state: 'st-1', iss: '' });
    expect(app.showScreen).toHaveBeenCalledWith('login');
    expect(app.setLoginError).toHaveBeenCalledWith('Sign-in was cancelled.');
    expect(app.MatrixClient.completeOidcAuth).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('mx_oidc_st-1')).toBeNull();
  });

  it('forgets the client id when the server no longer knows it', async () => {
    saveFlight(FLIGHT);
    saveClientId(FLIGHT.issuer, 'https://site.test/app.html', 'cid');
    const app = makeApp();
    await finishOidcLogin(app, { kind: 'error', error: 'invalid_client', description: '', state: 'st-1', iss: '' });
    expect(loadClientId(FLIGHT.issuer, 'https://site.test/app.html')).toBeNull();
  });

  it('refuses an error callback whose state is not the one sent', async () => {
    saveFlight(FLIGHT);
    const app = makeApp();
    await finishOidcLogin(app, { kind: 'error', error: 'access_denied', description: '', state: 'forged', iss: '' });
    expect(app.setLoginError.mock.calls[0][0]).toMatch(/does not match/);
  });

  it('shows the error and removes the SDK state entry when the code exchange fails', async () => {
    saveFlight(FLIGHT);
    sessionStorage.setItem('mx_oidc_st-1', 'pkce');
    const app = makeApp();
    app.MatrixClient.completeOidcAuth.mockRejectedValue(new Error('bad state'));
    await finishOidcLogin(app, CODE);
    expect(app.completeLogin).not.toHaveBeenCalled();
    expect(app.setLoginError).toHaveBeenCalled();
    expect(sessionStorage.getItem('mx_oidc_st-1')).toBeNull();
  });
});

describe('startOidcLogin', () => {
  const metadata = { issuer: 'https://account.example/', canCreate: true };

  it('sends the browser to the authorization URL', async () => {
    const app = makeApp();
    await startOidcLogin(app, { homeserver: 'https://matrix.example', metadata, create: true });
    expect(app.MatrixClient.beginOidcAuth).toHaveBeenCalledWith(expect.objectContaining({
      homeserver: 'https://matrix.example',
      metadata,
      create: true,
      origin: 'https://site.test',
    }));
    expect(app.location.href).toBe('https://account.example/authorize?x=1');
  });

  it('shows an error instead of navigating when registration fails', async () => {
    const app = makeApp();
    app.MatrixClient.beginOidcAuth.mockRejectedValue(new Error('Dynamic registration failed'));
    await startOidcLogin(app, { homeserver: 'https://matrix.example', metadata });
    expect(app.location.href).toBe('');
    expect(app.setLoginError).toHaveBeenCalled();
  });
});

const OIDC = { clientId: 'cid', issuer: 'i', tokenEndpoint: 't', revocationEndpoint: 'https://account.example/revoke', refreshToken: 'rt-0' };
const STORED = { homeserver: 'https://matrix.example', accessToken: 'at-0', userId: '@ana:matrix.example', displayName: 'A', oidc: OIDC };

describe('persistRefreshedTokens', () => {
  it('writes the new pair and expiry into the stored OIDC session', () => {
    saveAuthSession(STORED);
    persistRefreshedTokens({ accessToken: 'at-1', refreshToken: 'rt-1', expiresAt: 99, spentRefreshToken: 'rt-0' });
    const saved = loadAuthSession();
    expect(saved.accessToken).toBe('at-1');
    expect(saved.oidc).toMatchObject({ clientId: 'cid', refreshToken: 'rt-1', expiresAt: 99 });
  });

  it('does not overwrite a newer token another tab stored since this one spent its own', () => {
    saveAuthSession({ ...STORED, accessToken: 'at-B', oidc: { ...OIDC, refreshToken: 'rt-B' } });
    persistRefreshedTokens({ accessToken: 'at-1', refreshToken: 'rt-1', expiresAt: 99, spentRefreshToken: 'rt-0' });
    const saved = loadAuthSession();
    expect(saved.accessToken).toBe('at-B');
    expect(saved.oidc.refreshToken).toBe('rt-B');
  });

  it('leaves a password session alone', () => {
    saveAuthSession({ homeserver: 'https://m.x', accessToken: 'at-0', userId: '@a:x', displayName: 'A' });
    persistRefreshedTokens({ accessToken: 'at-1', refreshToken: 'rt-1', spentRefreshToken: 'rt-0' });
    expect(loadAuthSession().accessToken).toBe('at-0');
  });

  it('does nothing before a session is saved', () => {
    persistRefreshedTokens({ accessToken: 'at-1', refreshToken: 'rt-1', spentRefreshToken: 'rt-0' });
    expect(loadAuthSession()).toBeNull();
  });
});

describe('activateOidcSession', () => {
  const stubFetch = (response) => vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ (response));

  it('persists rotations through persistRefreshedTokens', async () => {
    saveAuthSession(STORED);
    const spy = stubFetch({ ok: true, status: 200, json: async () => ({ access_token: 'at-1', refresh_token: 'rt-1' }) });
    const r = activateOidcSession(makeApp(), { ...STORED });
    await r.refresh('rt-0');
    spy.mockRestore();
    expect(loadAuthSession().oidc.refreshToken).toBe('rt-1');
  });

  it('adopts a newer token another tab stored for the same user', async () => {
    saveAuthSession({ ...STORED, accessToken: 'at-B', oidc: { ...OIDC, refreshToken: 'rt-B', expiresAt: Date.now() + 600000 } });
    const spy = stubFetch({ ok: true, status: 200, json: async () => ({ access_token: 'x' }) });
    const r = activateOidcSession(makeApp(), { ...STORED });
    await r.refresh('rt-0');
    expect(spy).not.toHaveBeenCalled();
    expect(r.refreshToken()).toBe('rt-B');
    spy.mockRestore();
  });

  it('ignores stored tokens that belong to another user', async () => {
    saveAuthSession({ ...STORED, userId: '@other:matrix.example', oidc: { ...OIDC, refreshToken: 'rt-B' } });
    const spy = stubFetch({ ok: true, status: 200, json: async () => ({ access_token: 'at-1' }) });
    const r = activateOidcSession(makeApp(), { ...STORED });
    await r.refresh('rt-0');
    expect(spy.mock.calls[0][1].body.get('refresh_token')).toBe('rt-0');
    spy.mockRestore();
  });

  it('clears the saved session and shows login when the refresh token is rejected', async () => {
    saveAuthSession(STORED);
    saveActiveRoom({ roomId: '!r:x', roomName: 'R' });
    const app = makeApp();
    const spy = stubFetch({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) });
    const r = activateOidcSession(app, { ...STORED });
    await expect(r.refresh('rt-0')).rejects.toMatchObject({ oauthError: 'invalid_grant' });
    spy.mockRestore();

    expect(loadAuthSession()).toBeNull();
    expect(loadActiveRoom()).toBeNull();
    expect(getActiveRefresher()).toBeNull();
    expect(app.matrixVTTClient.destroy).toHaveBeenCalled();
    expect(app.auth).toBeNull();
    expect(app.showScreen).toHaveBeenCalledWith('login');
    expect(app.setLoginError.mock.calls[0][0]).toMatch(/sign in again/i);
  });
});

describe('expireOidcSession', () => {
  it('drops the session, the refresher and the open room, then shows login', async () => {
    saveAuthSession(STORED);
    const app = makeApp();
    activateOidcSession(app, { ...STORED });
    await expireOidcSession(app);
    expect(loadAuthSession()).toBeNull();
    expect(getActiveRefresher()).toBeNull();
    expect(app.currentSession).toBeNull();
    expect(app.showScreen).toHaveBeenCalledWith('login');
  });

  it('clears the cached timeline and unsent writes the way sign-out does', async () => {
    const key = pendingKey(STORAGE_KEYS.RETRY_QUEUE, { userId: '@ana:matrix.example', roomId: '!r:x' });
    localStorage.setItem(key, '[]');
    const app = makeApp();
    const resetAuth = vi.fn();
    app.resetAuth = resetAuth;
    await expireOidcSession(app);
    expect(app.MatrixClient.deleteStoreData).toHaveBeenCalledWith('@ana:matrix.example');
    expect(localStorage.getItem(key)).toBeNull();
    expect(resetAuth).toHaveBeenCalled();
  });
});

describe('endOidcSession', () => {
  it('revokes the newest refresh token with the client id', async () => {
    saveAuthSession(STORED);
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ ({ ok: true }));
    const r = activateOidcSession(makeApp(), { ...STORED });
    vi.spyOn(r, 'refreshToken').mockReturnValue('rt-live');

    await endOidcSession(OIDC);

    const [url, init] = spy.mock.calls[0];
    expect(url).toBe('https://account.example/revoke');
    expect(init.body.get('token')).toBe('rt-live');
    expect(init.body.get('token_type_hint')).toBe('refresh_token');
    expect(init.body.get('client_id')).toBe('cid');
    spy.mockRestore();
  });

  it('falls back to the stored record when the page holds no oidc object', async () => {
    saveAuthSession({ ...STORED, oidc: { ...OIDC, refreshToken: 'rt-stored' } });
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ ({ ok: true }));
    await endOidcSession(undefined);
    expect(spy.mock.calls[0][1].body.get('token')).toBe('rt-stored');
    spy.mockRestore();
  });

  it('resolves when the server is unreachable', async () => {
    saveAuthSession(STORED);
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    await expect(endOidcSession(OIDC)).resolves.toBe(false);
    spy.mockRestore();
  });
});
