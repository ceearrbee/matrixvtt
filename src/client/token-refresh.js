/**
 * Access-token refresh for OIDC sessions. MAS access tokens expire in
 * minutes and refresh tokens rotate (each is single use), so every
 * MatrixClient in the page shares one refresher, and tabs share the
 * stored token: two refreshers spending the same refresh token would
 * end the session. Within a tab one in-flight exchange serves every
 * caller. Across tabs a Web Lock serialises exchanges, and each exchange
 * first adopts a newer token another tab already stored.
 */

const LOCK_NAME = 'mxvtt-oidc-refresh';
const REFRESH_TIMEOUT_MS = 15000;
const REVOKE_TIMEOUT_MS = 5000;
const EXPIRY_MARGIN_MS = 30000;

let active = null;

export function setActiveRefresher(refresher) {
  active = refresher;
}

export function getActiveRefresher() {
  return active;
}

/** The shared refresher, but only for the user it was made for. */
export function getRefresherFor(userId) {
  return active && active.userId === userId ? active : null;
}

function timeoutSignal(ms) {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined;
}

/**
 * @param {{ userId: string, tokenEndpoint: string, clientId: string, accessToken: string, refreshToken: string, expiresAt?: number | null }} session
 * @param {{
 *   fetchFn?: typeof fetch,
 *   onTokens?: (t: {accessToken: string, refreshToken: string, expiresAt: number | null, spentRefreshToken: string}) => void,
 *   onRejected?: () => void,
 *   readStored?: () => ({accessToken: string, refreshToken: string, expiresAt?: number | null} | null),
 *   locks?: { request: (name: string, cb: () => Promise<any>) => Promise<any> } | null,
 *   timeoutMs?: number,
 *   now?: () => number,
 * }} [deps]
 */
export function createTokenRefresher(session, deps = {}) {
  const {
    fetchFn = (url, init) => fetch(url, init),
    onTokens = () => {},
    onRejected = () => {},
    readStored = () => null,
    locks = globalThis.navigator?.locks ?? null,
    timeoutMs = REFRESH_TIMEOUT_MS,
    now = Date.now,
  } = deps;
  let accessToken = session.accessToken;
  let refreshToken = session.refreshToken;
  let expiresAt = session.expiresAt ?? null;
  let inflight = null;

  const pair = () => ({
    accessToken,
    refreshToken,
    expiry: expiresAt ? new Date(expiresAt) : undefined,
  });

  // A stored token that differs from ours was rotated by another tab.
  function adoptStored() {
    const stored = readStored();
    if (!stored?.refreshToken || stored.refreshToken === refreshToken) return false;
    accessToken = stored.accessToken;
    refreshToken = stored.refreshToken;
    expiresAt = stored.expiresAt ?? null;
    return true;
  }

  async function exchange() {
    if (adoptStored() && expiresAt && expiresAt - now() > EXPIRY_MARGIN_MS) return pair();
    const spentRefreshToken = refreshToken;
    const res = await fetchFn(session.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: session.clientId,
      }),
      signal: timeoutSignal(timeoutMs),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || typeof body.access_token !== 'string') {
      // Without Web Locks a second tab may have won the race, so look
      // for its token before treating the rejection as the end.
      if (body.error === 'invalid_grant') {
        if (adoptStored()) return pair();
        onRejected();
      }
      throw Object.assign(new Error(`Token refresh failed: ${body.error ?? res.status}`), {
        httpStatus: res.status,
        oauthError: body.error,
      });
    }
    accessToken = body.access_token;
    refreshToken = body.refresh_token ?? refreshToken;
    expiresAt = typeof body.expires_in === 'number' ? now() + body.expires_in * 1000 : null;
    onTokens({ accessToken, refreshToken, expiresAt, spentRefreshToken });
    return pair();
  }

  return {
    userId: session.userId,
    clientId: session.clientId,
    accessToken: () => accessToken,
    refreshToken: () => refreshToken,
    expiresAt: () => expiresAt,
    /**
     * A caller holding an older refresh token gets the current pair
     * instead of spending the new token twice.
     */
    refresh(staleRefreshToken) {
      if (staleRefreshToken && staleRefreshToken !== refreshToken) {
        return Promise.resolve(pair());
      }
      inflight ??= (locks ? locks.request(LOCK_NAME, exchange) : exchange())
        .finally(() => { inflight = null; });
      return inflight;
    },
  };
}

const jsonResponse = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * A fetch for the SDK client of an OIDC session. The SDK refreshes
 * tokens itself and offers no refresh hook, so its refresh_token grant is
 * answered by the shared refresher in the shape of a token endpoint
 * reply, and every other request goes straight to fetch.
 */
export function refreshingFetch(refresher, fetchFn = (url, init) => fetch(url, init)) {
  return async (url, init) => {
    const body = init?.body;
    if (!(body instanceof URLSearchParams) || body.get('grant_type') !== 'refresh_token') {
      return fetchFn(url, init);
    }
    try {
      const { accessToken, refreshToken, expiry } = await refresher.refresh(body.get('refresh_token'));
      return jsonResponse(200, {
        token_type: 'Bearer',
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: expiry ? Math.max(1, Math.round((expiry.getTime() - Date.now()) / 1000)) : undefined,
      });
    } catch (err) {
      if (!err.oauthError) throw err;
      return jsonResponse(err.httpStatus, { error: err.oauthError });
    }
  };
}

/** Install the shared refresher for an OIDC auth record, or clear it for any other login. */
export function activateTokenRefresher(auth, deps = {}) {
  const oidc = auth?.oidc;
  if (!oidc?.refreshToken) {
    setActiveRefresher(null);
    return null;
  }
  const refresher = createTokenRefresher({
    userId: auth.userId,
    tokenEndpoint: oidc.tokenEndpoint,
    clientId: oidc.clientId,
    accessToken: auth.accessToken,
    refreshToken: oidc.refreshToken,
    expiresAt: oidc.expiresAt,
  }, deps);
  setActiveRefresher(refresher);
  return refresher;
}

/**
 * Ask the server to revoke a refresh token, which ends the session on
 * its side. Never throws: sign-out must finish when the server is
 * unreachable.
 */
export async function revokeRefreshToken({ revocationEndpoint, clientId }, token, fetchFn = (url, init) => fetch(url, init)) {
  if (!revocationEndpoint || !token) return false;
  try {
    const res = await fetchFn(revocationEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, token_type_hint: 'refresh_token', client_id: clientId }),
      signal: timeoutSignal(REVOKE_TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}
