/**
 * matrix-js-sdk 43+ refreshes OIDC tokens itself and has no refresh hook,
 * so this runs the real SDK: an expired token must reach the shared
 * refresher, and the retried request must carry the new token.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MatrixClient } from '../client/MatrixClient.js';
import { createTokenRefresher, setActiveRefresher } from '../client/token-refresh.js';

const HS = 'https://hs.example';
const USER = '@a:hs.example';
const TOKEN_ENDPOINT = 'https://account.example/token';
const METADATA = {
  issuer: 'https://account.example/',
  authorization_endpoint: 'https://account.example/authorize',
  token_endpoint: TOKEN_ENDPOINT,
  revocation_endpoint: 'https://account.example/revoke',
  registration_endpoint: 'https://account.example/register',
  response_modes_supported: ['query', 'fragment'],
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'],
};

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});
const bearerOf = (init) => new Headers(init.headers).get('Authorization');

let fetchSpy;
let tokenFetch;
let whoamiTokens;

function stubNetwork(refreshReply) {
  whoamiTokens = [];
  tokenFetch = vi.fn(refreshReply);
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const path = String(url);
    if (path.endsWith('/auth_metadata')) return json(METADATA);
    if (path.endsWith('/account/whoami')) {
      whoamiTokens.push(bearerOf(init));
      return bearerOf(init) === 'Bearer at-1'
        ? json({ user_id: USER })
        : json({ errcode: 'M_UNKNOWN_TOKEN', error: 'Expired', soft_logout: true }, 401);
    }
    return json({}, 404);
  });
}

function makeClient(onRejected = () => {}) {
  const refresher = createTokenRefresher(
    { userId: USER, tokenEndpoint: TOKEN_ENDPOINT, clientId: 'cid', accessToken: 'at-0', refreshToken: 'rt-0' },
    { fetchFn: tokenFetch, locks: null, onRejected },
  );
  setActiveRefresher(refresher);
  vi.spyOn(MatrixClient, '_createStore').mockReturnValue(null);
  return { refresher, client: new MatrixClient({ homeserver: HS, accessToken: 'at-0', userId: USER }) };
}

beforeEach(() => stubNetwork(async () => json({ access_token: 'at-1', refresh_token: 'rt-1', expires_in: 300 })));
afterEach(() => {
  vi.restoreAllMocks();
  setActiveRefresher(null);
});

describe('MatrixClient with the real SDK', () => {
  it('sends an expired token through the shared refresher and retries with the new one', async () => {
    const { refresher, client } = makeClient();

    await expect(client.sdk.whoami()).resolves.toMatchObject({ user_id: USER });

    expect(tokenFetch).toHaveBeenCalledOnce();
    const [url, init] = tokenFetch.mock.calls[0];
    expect(url).toBe(TOKEN_ENDPOINT);
    expect(init.body.get('refresh_token')).toBe('rt-0');
    expect(whoamiTokens).toEqual(['Bearer at-0', 'Bearer at-1']);
    expect(refresher.refreshToken()).toBe('rt-1');
    expect(client.accessToken).toBe('at-1');
  });

  it('ends the session when the server answers invalid_grant', async () => {
    expectConsoleError(/errcode/);
    expectConsoleError(/Failed to refresh token/);
    stubNetwork(async () => json({ error: 'invalid_grant' }, 400));
    const onRejected = vi.fn();
    const { client } = makeClient(onRejected);
    const loggedOut = vi.fn();
    client.sdk.on('Session.logged_out', loggedOut);

    await expect(client.sdk.whoami()).rejects.toMatchObject({ errcode: 'M_UNKNOWN_TOKEN' });
    expect(onRejected).toHaveBeenCalledOnce();
    expect(loggedOut).toHaveBeenCalled();
  });
});
