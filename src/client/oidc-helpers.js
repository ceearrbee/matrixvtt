/**
 * Pure helpers for OIDC sign-in against Matrix Authentication Service
 * servers (matrix.org and others). No network and no SDK: the SDK
 * boundary lives in oidc-sdk.js so these run under plain Vitest.
 */

const FLIGHT_KEY = 'mxvtt:oidc-in-flight';
const CLIENT_IDS_KEY = 'mxvtt:oidc-client-ids';

/**
 * Can this server's auth metadata drive an in-app sign-in? Needs the
 * three endpoints, S256 PKCE and dynamic registration (a static site
 * has no client secret to ship).
 */
export function oidcSupport(metadata) {
  const m = metadata ?? {};
  const available = Boolean(
    m.authorization_endpoint
    && m.token_endpoint
    && m.registration_endpoint
    && m.code_challenge_methods_supported?.includes('S256'),
  );
  const canCreate = available && Boolean(m.prompt_values_supported?.includes('create'));
  return { available, canCreate };
}

/** Client metadata sent to the server's registration endpoint, built from where the app is served. */
export function oidcClientMetadata({ origin, base = '/' }) {
  const dir = base.endsWith('/') ? base : `${base}/`;
  const clientUri = `${origin}${dir}`;
  return {
    clientName: 'MatrixVTT',
    clientUri,
    applicationType: 'web',
    redirectUris: [`${clientUri}app.html`],
  };
}

/**
 * What the OIDC server sent back on the redirect, or null when the URL is
 * not a callback. Both kinds carry `state`, which the app sent, so a bare
 * `?error=` on some other URL is not mistaken for one. `iss` is the
 * issuer identifier of RFC 9207, when the server sends it.
 */
export function parseOidcCallback(search) {
  const params = new URLSearchParams(search);
  const state = params.get('state');
  if (!state) return null;
  const iss = params.get('iss') ?? '';
  const error = params.get('error');
  if (error) return { kind: 'error', error, description: params.get('error_description') ?? '', state, iss };
  const code = params.get('code');
  if (code) return { kind: 'code', code, state, iss };
  return null;
}

const trimSlash = (s) => String(s).replace(/\/+$/, '');

/**
 * Does this callback answer the sign-in this tab started? The state must
 * match the one sent, and an `iss` the server includes must name the
 * issuer the sign-in began with (a mix-up attack points the browser at a
 * different server's callback). A server that advertises `iss` must send
 * it, or a stripped `iss` would skip the check. Returns '' when it does.
 */
export function callbackMismatch(callback, flight) {
  if (!flight) return 'No sign-in was started in this tab.';
  if (!flight.state || callback.state !== flight.state) return 'This sign-in response does not match the one this tab started.';
  if (flight.issRequired && !callback.iss) {
    return 'This sign-in response came from a different server than the one you chose.';
  }
  if (callback.iss && trimSlash(callback.iss) !== trimSlash(flight.issuer)) {
    return 'This sign-in response came from a different server than the one you chose.';
  }
  return '';
}

/** The SDK keeps its PKCE state under mx_oidc_<state>; drop it when a sign-in ends without a token exchange. */
export function forgetOidcState(state, storage = window.sessionStorage) {
  try { storage.removeItem(`mx_oidc_${state}`); } catch { /* private mode */ }
}

export function oidcErrorMessage(callback) {
  if (callback.error === 'access_denied') return 'Sign-in was cancelled.';
  return `The server could not sign you in${callback.description ? `: ${callback.description}` : '.'}`;
}

/** Fresh random value for the OIDC nonce. */
export function randomNonce(cryptoApi = globalThis.crypto) {
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The redirect is a full page navigation, so what the callback needs
 * is parked in sessionStorage: it proves this tab started a sign-in,
 * holds the state to compare on return, and carries the token and
 * revocation endpoints for later refreshes and sign-out.
 */
export function saveFlight(flight, storage = window.sessionStorage) {
  try { storage.setItem(FLIGHT_KEY, JSON.stringify(flight)); } catch { /* private mode */ }
}

export function takeFlight(storage = window.sessionStorage) {
  try {
    const raw = storage.getItem(FLIGHT_KEY);
    storage.removeItem(FLIGHT_KEY);
    const flight = JSON.parse(raw || 'null');
    return flight
      && typeof flight.issuer === 'string'
      && typeof flight.tokenEndpoint === 'string'
      && typeof flight.state === 'string'
      ? flight
      : null;
  } catch {
    return null;
  }
}

export function hasFlight(storage = window.sessionStorage) {
  try { return storage.getItem(FLIGHT_KEY) !== null; } catch { return false; }
}

/**
 * A server that has dropped our registration shows invalid_client on its
 * own page and never redirects back, so a sign-in found unfinished on a
 * plain load also drops the cached client id; the next attempt registers again.
 */
export function dropAbandonedFlight() {
  const flight = takeFlight();
  if (flight) forgetClientId(flight.issuer);
}

/** Registered client ids are reused per issuer and redirect URI so each sign-in does not register again. */
export function loadClientId(issuer, redirectUri, storage = window.localStorage) {
  try {
    const entry = JSON.parse(storage.getItem(CLIENT_IDS_KEY) || '{}')[issuer];
    return entry?.redirectUri === redirectUri && typeof entry.clientId === 'string' ? entry.clientId : null;
  } catch {
    return null;
  }
}

export function saveClientId(issuer, redirectUri, clientId, storage = window.localStorage) {
  try {
    const all = JSON.parse(storage.getItem(CLIENT_IDS_KEY) || '{}');
    all[issuer] = { clientId, redirectUri };
    storage.setItem(CLIENT_IDS_KEY, JSON.stringify(all));
  } catch { /* private mode */ }
}

export function forgetClientId(issuer, storage = window.localStorage) {
  try {
    const all = JSON.parse(storage.getItem(CLIENT_IDS_KEY) || '{}');
    delete all[issuer];
    storage.setItem(CLIENT_IDS_KEY, JSON.stringify(all));
  } catch { /* private mode */ }
}
