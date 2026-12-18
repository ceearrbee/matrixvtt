/**
 * StandaloneApp.bootstrap handles the OIDC redirect: with a sign-in
 * parked in sessionStorage, code and state in the URL finish the login
 * and the URL is cleared. Without one, the same params are ignored.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const finishOidcLogin = vi.fn().mockResolvedValue(undefined);
vi.mock('../standalone/oidc-login.js', () => ({
  finishOidcLogin: (...a) => finishOidcLogin(...a),
  persistRefreshedTokens: vi.fn(),
  startOidcLogin: vi.fn(),
}));
vi.mock('../standalone/StandaloneShell.jsx', () => ({ mountStandaloneShell: vi.fn() }));

import { StandaloneApp } from '../standalone/bootstrap.js';
import { saveFlight, saveClientId, loadClientId, hasFlight } from '../client/oidc-helpers.js';

const FLIGHT = {
  issuer: 'https://a/',
  tokenEndpoint: 'https://a/token',
  state: 'xyz',
  clientId: 'cid',
  redirectUri: 'https://site.test/matrixvtt/app.html',
  homeserver: 'https://hs.example',
  codeVerifier: 'verifier',
  deviceId: 'DEVICE',
};

function makeApp(search) {
  const history = { replaceState: vi.fn() };
  const app = new StandaloneApp({
    doc: document,
    win: window,
    history,
    location: { search, pathname: '/matrixvtt/app.html', origin: 'https://site.test' },
    container: document.createElement('div'),
    matrixClientClass: /** @type {any} */ (function () {}),
    matrixVTTClient: undefined,
  });
  return { app, history };
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  finishOidcLogin.mockClear();
});

describe('bootstrap OIDC callback', () => {
  it('finishes the login and clears the URL when this tab started a sign-in', async () => {
    saveFlight(FLIGHT);
    const { app, history } = makeApp('?code=abc&state=xyz');
    await app.bootstrap();
    expect(finishOidcLogin).toHaveBeenCalledWith(app, { kind: 'code', code: 'abc', state: 'xyz', iss: '' });
    expect(history.replaceState).toHaveBeenCalledWith({}, '', '/matrixvtt/app.html');
  });

  it('passes an error redirect through', async () => {
    saveFlight(FLIGHT);
    const { app } = makeApp('?error=access_denied&state=xyz');
    await app.bootstrap();
    expect(finishOidcLogin.mock.calls[0][1]).toMatchObject({ kind: 'error', error: 'access_denied' });
  });

  it('clears the URL and points to the original tab when no sign-in was started in this tab', async () => {
    const { app, history } = makeApp('?code=abc&state=xyz');
    app.setLoginError = vi.fn();
    await app.bootstrap();
    expect(finishOidcLogin).not.toHaveBeenCalled();
    expect(history.replaceState).toHaveBeenCalledWith({}, '', '/matrixvtt/app.html');
    expect(app.setLoginError).toHaveBeenCalledWith(expect.stringMatching(/Finish signing in in the tab that started it/));
  });

  it('does the same for an error redirect without a sign-in', async () => {
    const { app, history } = makeApp('?error=access_denied&state=xyz');
    app.setLoginError = vi.fn();
    await app.bootstrap();
    expect(history.replaceState).toHaveBeenCalled();
    expect(app.setLoginError).toHaveBeenCalledWith(expect.stringMatching(/tab that started it/));
  });

  it('drops a sign-in that never came back, and its client id, on a plain load', async () => {
    saveClientId('https://a/', 'https://site.test/matrixvtt/app.html', 'cid');
    saveFlight(FLIGHT);
    const { app } = makeApp('');
    app.setLoginError = vi.fn();
    await app.bootstrap();
    expect(hasFlight()).toBe(false);
    expect(loadClientId('https://a/', 'https://site.test/matrixvtt/app.html')).toBeNull();
  });

  it('leaves an unrelated URL alone', async () => {
    const { app, history } = makeApp('?error=oops');
    app.setLoginError = vi.fn();
    await app.bootstrap();
    expect(history.replaceState).not.toHaveBeenCalled();
    expect(app.setLoginError).not.toHaveBeenCalled();
  });
});
