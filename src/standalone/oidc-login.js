/**
 * OIDC sign-in and sign-up for the standalone app. Like the SSO flow in
 * auth.js it spans a full page redirect: startOidcLogin leaves the app,
 * and finishOidcLogin runs from bootstrap() when the server sends the
 * browser back with a code and state. Both end in the hooks the shell
 * installs on the app (completeLogin, setLoginError, showScreen).
 */

import { describeAuthError } from './auth-errors.js';
import {
  activateTokenRefresher, getActiveRefresher, revokeRefreshToken,
} from '../client/token-refresh.js';
import {
  callbackMismatch, forgetClientId, forgetOidcState, oidcErrorMessage, takeFlight,
} from '../client/oidc-helpers.js';

const STALE_CLIENT_ERRORS = ['invalid_client', 'unauthorized_client'];
import { loadAuthSession, saveAuthSession } from './sessionStore.js';
import { clearLocalSession } from './local-session.js';

function appBase() {
  return import.meta.env?.BASE_URL ?? '/';
}

/** Send the browser to the server's sign-in page, or its sign-up page with `create`. */
export async function startOidcLogin(app, { homeserver, metadata, create = false }) {
  try {
    const url = await app.MatrixClient.beginOidcAuth({
      homeserver,
      metadata,
      create,
      origin: app.location.origin,
      base: appBase(),
    });
    app.location.href = url;
  } catch (err) {
    app.setLoginError(describeAuthError(err, { context: 'sso' }));
  }
}

/**
 * Keep the stored session in step when the shared refresher swaps
 * tokens. A newer token another tab stored is never overwritten, and
 * before the first save there is nothing to update: finishOidcLogin
 * builds the saved record from the refresher's current tokens.
 */
export function persistRefreshedTokens({ accessToken, refreshToken, expiresAt, spentRefreshToken }) {
  const saved = loadAuthSession();
  if (!saved?.oidc) return;
  if (spentRefreshToken && saved.oidc.refreshToken !== spentRefreshToken) return;
  saveAuthSession({ ...saved, accessToken, oidc: { ...saved.oidc, refreshToken, expiresAt } });
}

/** The tokens another tab stored for this user, for the refresher to adopt. */
function readStoredTokens(userId) {
  const saved = loadAuthSession();
  if (!saved?.oidc || saved.userId !== userId) return null;
  return {
    accessToken: saved.accessToken,
    refreshToken: saved.oidc.refreshToken,
    expiresAt: saved.oidc.expiresAt ?? null,
  };
}

/** The server rejected the refresh token: the session is over, so drop it and show the login screen. */
export async function expireOidcSession(app) {
  await clearLocalSession(app);
  app.showScreen('login');
  app.setLoginError('Your sign-in expired. Sign in again to continue.');
}

/** Install the shared refresher for a login or a restored session. */
export function activateOidcSession(app, auth) {
  return activateTokenRefresher(auth, {
    onTokens: persistRefreshedTokens,
    onRejected: () => expireOidcSession(app),
    readStored: () => readStoredTokens(auth.userId),
  });
}

/** Revoke the session's refresh token on the server. Never throws; the caller clears local state either way. */
export function endOidcSession(oidc) {
  const record = oidc ?? loadAuthSession()?.oidc;
  const token = getActiveRefresher()?.refreshToken()
    ?? loadAuthSession()?.oidc?.refreshToken
    ?? record?.refreshToken;
  return revokeRefreshToken({ revocationEndpoint: record?.revocationEndpoint, clientId: record?.clientId }, token);
}

export async function finishOidcLogin(app, callback) {
  const flight = takeFlight();
  const mismatch = callbackMismatch(callback, flight);
  if (mismatch || callback.kind === 'error') {
    forgetOidcState(callback.state);
    if (!mismatch && STALE_CLIENT_ERRORS.includes(callback.error)) forgetClientId(flight.issuer);
    app.showScreen('login');
    app.setLoginError(mismatch || oidcErrorMessage(callback));
    return;
  }
  try {
    const grant = await app.MatrixClient.completeOidcAuth(callback.code, callback.state);
    if (!grant.refreshToken) throw new Error('The server returned an unexpected sign-in response.');
    const { user_id: userId } = await app.MatrixClient.loginWithToken(grant.homeserver, grant.accessToken);
    const oidc = {
      clientId: grant.clientId,
      issuer: grant.issuer,
      tokenEndpoint: flight.tokenEndpoint,
      revocationEndpoint: flight.revocationEndpoint,
      refreshToken: grant.refreshToken,
      expiresAt: grant.expiresAt ?? null,
    };
    const refresher = activateOidcSession(app, { userId, accessToken: grant.accessToken, oidc });
    const client = new app.MatrixClient({
      homeserver: grant.homeserver,
      accessToken: grant.accessToken,
      userId,
    });
    const profile = await client.getProfile(userId).catch(() => ({}));
    // Tokens may have rotated while the profile loaded and nothing is saved
    // yet, so the record handed to the shell comes from the refresher.
    app.completeLogin({
      homeserver: grant.homeserver,
      accessToken: refresher.accessToken(),
      userId,
      displayName: profile.displayname || userId,
      oidc: { ...oidc, refreshToken: refresher.refreshToken(), expiresAt: refresher.expiresAt() },
      client,
    });
  } catch (err) {
    forgetOidcState(callback.state);
    activateTokenRefresher(null);
    app.showScreen('login');
    app.setLoginError(describeAuthError(err, { context: 'sso' }));
  }
}
