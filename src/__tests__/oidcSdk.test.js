/**
 * The OIDC sign-in against the real matrix-js-sdk OAuth2 class, with only
 * the network stubbed: registration, the authorization URL, the PKCE
 * round trip through the flight record, and the code exchange.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { beginOidcAuth, completeOidcAuth } from '../client/oidc-sdk.js';
import { takeFlight, saveClientId } from '../client/oidc-helpers.js';

const METADATA = {
  issuer: 'https://account.example/',
  authorization_endpoint: 'https://account.example/authorize',
  token_endpoint: 'https://account.example/token',
  revocation_endpoint: 'https://account.example/revoke',
  registration_endpoint: 'https://account.example/register',
  grant_types_supported: ['authorization_code', 'refresh_token'],
  canCreate: true,
};
const ARGS = { homeserver: 'matrix.example', metadata: METADATA, origin: 'https://site.test', base: '/vtt/' };
const REDIRECT = 'https://site.test/vtt/app.html';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let fetchSpy;
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (
    String(url).endsWith('/register') ? json({ client_id: 'cid-new' }) : json({}, 404)
  ));
});
afterEach(() => fetchSpy.mockRestore());

describe('beginOidcAuth', () => {
  it('registers with the snake_case metadata the server reads', async () => {
    await beginOidcAuth(ARGS);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe(METADATA.registration_endpoint);
    expect(JSON.parse(init.body)).toMatchObject({
      client_name: 'MatrixVTT',
      client_uri: 'https://site.test/vtt/',
      application_type: 'web',
      redirect_uris: [REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
    });
  });

  it('builds a query-mode authorization URL and keeps its state and PKCE seed in the flight', async () => {
    const url = new URL(await beginOidcAuth(ARGS));
    const flight = takeFlight();
    const p = url.searchParams;
    expect(url.origin + url.pathname).toBe(METADATA.authorization_endpoint);
    expect(p.get('response_mode')).toBe('query');
    expect(p.get('client_id')).toBe('cid-new');
    expect(p.get('redirect_uri')).toBe(REDIRECT);
    expect(p.get('prompt')).toBeNull();
    expect(p.get('state')).toBe(flight.state);
    expect(flight.state).toMatch(/^[0-9a-f]{32}$/);
    expect(p.get('scope')).toContain(`urn:matrix:client:device:${flight.deviceId}`);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(flight.codeVerifier));
    expect(p.get('code_challenge_method')).toBe('S256');
    expect(p.get('code_challenge')).toBe(base64Url(new Uint8Array(digest)));
  });

  it('saves what the callback needs to rebuild the client', async () => {
    await beginOidcAuth(ARGS);
    expect(takeFlight()).toMatchObject({
      issuer: METADATA.issuer,
      tokenEndpoint: METADATA.token_endpoint,
      revocationEndpoint: METADATA.revocation_endpoint,
      issRequired: false,
      clientId: 'cid-new',
      redirectUri: REDIRECT,
      homeserver: 'https://matrix.example',
    });
  });

  it('asks for the sign-up page only when the server offers it', async () => {
    expect(new URL(await beginOidcAuth({ ...ARGS, create: true })).searchParams.get('prompt')).toBe('create');
    expect(new URL(await beginOidcAuth({ ...ARGS, create: true, metadata: { ...METADATA, canCreate: false } }))
      .searchParams.get('prompt')).toBeNull();
  });

  it('reuses a registered client id', async () => {
    saveClientId(METADATA.issuer, REDIRECT, 'cid-old');
    const url = new URL(await beginOidcAuth(ARGS));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(url.searchParams.get('client_id')).toBe('cid-old');
  });
});

describe('completeOidcAuth', () => {
  it('exchanges the code with the verifier, client and redirect saved at the start', async () => {
    await beginOidcAuth(ARGS);
    const flight = takeFlight();
    fetchSpy.mockResolvedValue(json({ token_type: 'Bearer', access_token: 'at', refresh_token: 'rt', expires_in: 300 }));

    const before = Date.now();
    const grant = await completeOidcAuth('the-code', flight);

    const [url, init] = fetchSpy.mock.calls.at(-1);
    expect(url).toBe(METADATA.token_endpoint);
    expect(Object.fromEntries(init.body)).toEqual({
      grant_type: 'authorization_code',
      client_id: 'cid-new',
      code_verifier: flight.codeVerifier,
      redirect_uri: REDIRECT,
      code: 'the-code',
    });
    expect(grant).toMatchObject({
      homeserver: 'https://matrix.example',
      clientId: 'cid-new',
      issuer: METADATA.issuer,
      accessToken: 'at',
      refreshToken: 'rt',
    });
    expect(grant.expiresAt).toBeGreaterThanOrEqual(before + 300000);
  });

  it('leaves the expiry open when the server gives none', async () => {
    await beginOidcAuth(ARGS);
    fetchSpy.mockResolvedValue(json({ token_type: 'bearer', access_token: 'at' }));
    const grant = await completeOidcAuth('c', takeFlight());
    expect(grant.expiresAt).toBeNull();
    expect(grant.refreshToken).toBeUndefined();
  });

  it('throws when the token endpoint refuses the code', async () => {
    expectConsoleError(/errcode/);
    await beginOidcAuth(ARGS);
    fetchSpy.mockResolvedValue(json({ error: 'invalid_grant' }, 400));
    await expect(completeOidcAuth('c', takeFlight())).rejects.toThrow();
  });
});
