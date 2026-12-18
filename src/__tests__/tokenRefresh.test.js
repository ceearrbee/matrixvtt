import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  createTokenRefresher, activateTokenRefresher, getActiveRefresher, getRefresherFor,
  setActiveRefresher, revokeRefreshToken, refreshingFetch,
} from '../client/token-refresh.js';

const SESSION = {
  userId: '@a:hs.example',
  tokenEndpoint: 'https://account.example/token',
  clientId: 'cid',
  accessToken: 'at-0',
  refreshToken: 'rt-0',
};

const okResponse = (body) => ({ ok: true, status: 200, json: async () => body });
const errResponse = (status, error) => ({ ok: false, status, json: async () => ({ error }) });
const make = (deps = {}, session = SESSION) => createTokenRefresher(session, { locks: null, ...deps });

afterEach(() => setActiveRefresher(null));

describe('createTokenRefresher', () => {
  it('posts a refresh_token grant and returns the new pair with an expiry', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({
      access_token: 'at-1', refresh_token: 'rt-1', expires_in: 300,
    }));
    const onTokens = vi.fn();
    const r = make({ fetchFn, onTokens, now: () => 1000 });

    const out = await r.refresh('rt-0');

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(SESSION.tokenEndpoint);
    expect(init.body.get('grant_type')).toBe('refresh_token');
    expect(init.body.get('refresh_token')).toBe('rt-0');
    expect(init.body.get('client_id')).toBe('cid');
    expect(out).toMatchObject({ accessToken: 'at-1', refreshToken: 'rt-1' });
    expect(out.expiry).toEqual(new Date(1000 + 300000));
    expect(onTokens).toHaveBeenCalledWith({
      accessToken: 'at-1', refreshToken: 'rt-1', expiresAt: 301000, spentRefreshToken: 'rt-0',
    });
    expect(r.accessToken()).toBe('at-1');
    expect(r.refreshToken()).toBe('rt-1');
  });

  it('shares one request between concurrent callers', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({ access_token: 'at-1', refresh_token: 'rt-1' }));
    const r = make({ fetchFn });
    await Promise.all([r.refresh('rt-0'), r.refresh('rt-0')]);
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it('hands a caller with a spent refresh token the current pair and its expiry without a request', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({
      access_token: 'at-1', refresh_token: 'rt-1', expires_in: 300,
    }));
    const r = make({ fetchFn, now: () => 1000 });
    await r.refresh('rt-0');

    const out = await r.refresh('rt-0');

    expect(fetchFn).toHaveBeenCalledOnce();
    expect(out).toMatchObject({ accessToken: 'at-1', refreshToken: 'rt-1' });
    expect(out.expiry).toEqual(new Date(301000));
  });

  it('keeps the old refresh token when the server sends no new one', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({ access_token: 'at-1' }));
    const r = make({ fetchFn });
    expect((await r.refresh('rt-0')).refreshToken).toBe('rt-0');
  });

  it('allows a new request after a failure', async () => {
    const fetchFn = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(okResponse({ access_token: 'at-1', refresh_token: 'rt-1' }));
    const r = make({ fetchFn });
    await expect(r.refresh('rt-0')).rejects.toThrow('offline');
    await expect(r.refresh('rt-0')).resolves.toMatchObject({ accessToken: 'at-1' });
  });

  it('gives the refresh request a 15 second timeout signal', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({ access_token: 'at-1' }));
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    await make({ fetchFn }).refresh('rt-0');
    expect(timeout).toHaveBeenCalledWith(15000);
    expect(fetchFn.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    timeout.mockRestore();
  });
});

describe('rejection handling', () => {
  it('tags invalid_grant, tells onRejected, and leaves the tokens alone', async () => {
    const onRejected = vi.fn();
    const fetchFn = vi.fn().mockResolvedValue(errResponse(400, 'invalid_grant'));
    const r = make({ fetchFn, onRejected });
    await expect(r.refresh('rt-0')).rejects.toMatchObject({ httpStatus: 400, oauthError: 'invalid_grant' });
    expect(onRejected).toHaveBeenCalledOnce();
    expect(r.accessToken()).toBe('at-0');
  });

  it.each([
    ['a 500', errResponse(500, 'server_error')],
    ['a 503 with no body', { ok: false, status: 503, json: async () => { throw new Error('html'); } }],
    ['invalid_client', errResponse(401, 'invalid_client')],
  ])('does not end the session on %s', async (_name, response) => {
    const onRejected = vi.fn();
    const r = make({ fetchFn: vi.fn().mockResolvedValue(response), onRejected });
    const err = await r.refresh('rt-0').catch((e) => e);
    expect(err.oauthError).not.toBe('invalid_grant');
    expect(onRejected).not.toHaveBeenCalled();
  });
});

describe('cross-tab refresh', () => {
  it('adopts a newer stored pair that is still fresh instead of spending its own token', async () => {
    const fetchFn = vi.fn();
    const readStored = vi.fn().mockReturnValue({ accessToken: 'at-B', refreshToken: 'rt-B', expiresAt: 500000 });
    const r = make({ fetchFn, readStored, now: () => 1000 });

    const out = await r.refresh('rt-0');

    expect(fetchFn).not.toHaveBeenCalled();
    expect(out).toMatchObject({ accessToken: 'at-B', refreshToken: 'rt-B' });
    expect(r.refreshToken()).toBe('rt-B');
  });

  it('spends the adopted refresh token when the stored access token is about to expire', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({ access_token: 'at-2', refresh_token: 'rt-2' }));
    const readStored = vi.fn().mockReturnValue({ accessToken: 'at-B', refreshToken: 'rt-B', expiresAt: 1010 });
    const r = make({ fetchFn, readStored, now: () => 1000 });

    await r.refresh('rt-0');

    expect(fetchFn.mock.calls[0][1].body.get('refresh_token')).toBe('rt-B');
  });

  it('spends the adopted refresh token when the stored pair has no known expiry', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({ access_token: 'at-2' }));
    const readStored = vi.fn().mockReturnValue({ accessToken: 'at-B', refreshToken: 'rt-B' });
    await make({ fetchFn, readStored }).refresh('rt-0');
    expect(fetchFn.mock.calls[0][1].body.get('refresh_token')).toBe('rt-B');
  });

  it('spends its own token when the stored one matches', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse({ access_token: 'at-1' }));
    const readStored = vi.fn().mockReturnValue({ accessToken: 'at-0', refreshToken: 'rt-0' });
    await make({ fetchFn, readStored }).refresh('rt-0');
    expect(fetchFn.mock.calls[0][1].body.get('refresh_token')).toBe('rt-0');
  });

  it('treats invalid_grant as a lost race when another tab stored a newer token meanwhile', async () => {
    const onRejected = vi.fn();
    const stored = [null, { accessToken: 'at-B', refreshToken: 'rt-B', expiresAt: null }];
    const readStored = vi.fn(() => stored.shift() ?? null);
    const fetchFn = vi.fn().mockResolvedValue(errResponse(400, 'invalid_grant'));
    const r = make({ fetchFn, readStored, onRejected });

    await expect(r.refresh('rt-0')).resolves.toMatchObject({ accessToken: 'at-B', refreshToken: 'rt-B' });
    expect(onRejected).not.toHaveBeenCalled();
  });

  it('runs the exchange inside a Web Lock when the browser has them', async () => {
    const order = [];
    const locks = {
      request: vi.fn(async (name, cb) => {
        order.push(`lock:${name}`);
        const out = await cb();
        order.push('unlock');
        return out;
      }),
    };
    const fetchFn = vi.fn(async () => {
      order.push('fetch');
      return okResponse({ access_token: 'at-1', refresh_token: 'rt-1' });
    });
    await createTokenRefresher(SESSION, { fetchFn, locks }).refresh('rt-0');
    expect(order).toEqual(['lock:mxvtt-oidc-refresh', 'fetch', 'unlock']);
  });

  it('reads the stored tokens inside the lock, after waiting for it', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const locks = { request: vi.fn(async (_n, cb) => { await gate; return cb(); }) };
    const readStored = vi.fn().mockReturnValue(null);
    const fetchFn = vi.fn().mockResolvedValue(okResponse({ access_token: 'at-1' }));
    const p = createTokenRefresher(SESSION, { fetchFn, locks, readStored }).refresh('rt-0');
    expect(readStored).not.toHaveBeenCalled();
    release();
    await p;
    expect(readStored).toHaveBeenCalled();
  });
});

describe('activateTokenRefresher and getRefresherFor', () => {
  const auth = {
    userId: '@a:hs.example',
    accessToken: 'at-0',
    oidc: { clientId: 'cid', tokenEndpoint: 'https://a/token', refreshToken: 'rt-0', expiresAt: 5 },
  };

  it('installs a refresher bound to the user, carrying the stored expiry', () => {
    const r = activateTokenRefresher(auth);
    expect(getActiveRefresher()).toBe(r);
    expect(r.userId).toBe('@a:hs.example');
    expect(r.refreshToken()).toBe('rt-0');
    expect(r.expiresAt()).toBe(5);
  });

  it('is returned only for the user it belongs to', () => {
    activateTokenRefresher(auth);
    expect(getRefresherFor('@a:hs.example')).not.toBeNull();
    expect(getRefresherFor('@someone-else:hs.example')).toBeNull();
  });

  it('clears for a password session and on sign-out', () => {
    activateTokenRefresher(auth);
    expect(activateTokenRefresher({ userId: '@a:x', accessToken: 'x' })).toBeNull();
    expect(getActiveRefresher()).toBeNull();
    activateTokenRefresher(auth);
    activateTokenRefresher(null);
    expect(getActiveRefresher()).toBeNull();
  });
});

describe('revokeRefreshToken', () => {
  const endpoint = { revocationEndpoint: 'https://account.example/revoke', clientId: 'cid' };

  it('posts the token with the refresh_token hint and the client id', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true });
    await expect(revokeRefreshToken(endpoint, 'rt-9', fetchFn)).resolves.toBe(true);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://account.example/revoke');
    expect(init.method).toBe('POST');
    expect(init.body.get('token')).toBe('rt-9');
    expect(init.body.get('token_type_hint')).toBe('refresh_token');
    expect(init.body.get('client_id')).toBe('cid');
  });

  it('returns false instead of throwing when the server is unreachable', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('offline'));
    await expect(revokeRefreshToken(endpoint, 'rt-9', fetchFn)).resolves.toBe(false);
  });

  it('returns false on an error status', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(revokeRefreshToken(endpoint, 'rt-9', fetchFn)).resolves.toBe(false);
  });

  it('does nothing without an endpoint or a token', async () => {
    const fetchFn = vi.fn();
    expect(await revokeRefreshToken({ clientId: 'cid' }, 'rt-9', fetchFn)).toBe(false);
    expect(await revokeRefreshToken(endpoint, undefined, fetchFn)).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('refreshingFetch', () => {
  const REFRESH_URL = 'https://account.example/token';
  const grant = (token = 'rt-0') => ({
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token, client_id: 'cid' }),
  });

  it('answers a refresh grant from the refresher in token endpoint shape', async () => {
    const refresher = { refresh: vi.fn().mockResolvedValue({
      accessToken: 'at-1', refreshToken: 'rt-1', expiry: new Date(Date.now() + 300000),
    }) };
    const fetchFn = vi.fn();

    const res = await refreshingFetch(refresher, fetchFn)(REFRESH_URL, grant());

    expect(refresher.refresh).toHaveBeenCalledWith('rt-0');
    expect(fetchFn).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ token_type: 'Bearer', access_token: 'at-1', refresh_token: 'rt-1' });
    expect(body.expires_in).toBeGreaterThan(295);
    expect(body.expires_in).toBeLessThanOrEqual(300);
  });

  it('leaves expires_in out when the tokens have no expiry', async () => {
    const refresher = { refresh: vi.fn().mockResolvedValue({ accessToken: 'at-1', refreshToken: 'rt-1' }) };
    const body = await (await refreshingFetch(refresher, vi.fn())(REFRESH_URL, grant())).json();
    expect(body).not.toHaveProperty('expires_in');
  });

  it('turns a rejected grant into the server\'s error reply so the SDK ends the session', async () => {
    const err = Object.assign(new Error('x'), { httpStatus: 400, oauthError: 'invalid_grant' });
    const refresher = { refresh: vi.fn().mockRejectedValue(err) };
    const res = await refreshingFetch(refresher, vi.fn())(REFRESH_URL, grant());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_grant' });
  });

  it('rethrows a network failure so the SDK retries', async () => {
    const refresher = { refresh: vi.fn().mockRejectedValue(new TypeError('offline')) };
    await expect(refreshingFetch(refresher, vi.fn())(REFRESH_URL, grant())).rejects.toThrow('offline');
  });

  it('passes every other request through untouched', async () => {
    const refresher = { refresh: vi.fn() };
    const fetchFn = vi.fn().mockResolvedValue('reply');
    const init = { method: 'GET', headers: { Authorization: 'Bearer at-0' } };
    await expect(refreshingFetch(refresher, fetchFn)('https://hs.example/x', init)).resolves.toBe('reply');
    expect(fetchFn).toHaveBeenCalledWith('https://hs.example/x', init);
    expect(refresher.refresh).not.toHaveBeenCalled();
  });

  it('does not treat another grant type as a refresh', async () => {
    const refresher = { refresh: vi.fn() };
    const fetchFn = vi.fn().mockResolvedValue('reply');
    const init = { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code' }) };
    await refreshingFetch(refresher, fetchFn)(REFRESH_URL, init);
    expect(refresher.refresh).not.toHaveBeenCalled();
  });
});
