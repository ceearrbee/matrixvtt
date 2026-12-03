/**
 * MatrixClient wiring for OIDC sessions: every client built while an
 * OIDC refresher is active gets the shared refresh function and always
 * reads the newest access token. Password sessions get neither.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const created = [];

vi.mock('matrix-js-sdk', () => {
  class TokenRefreshLogoutError extends Error {}
  return {
    TokenRefreshLogoutError,
    createClient: vi.fn((opts) => {
      const client = { opts, on: vi.fn(), getAccessToken: () => opts.accessToken };
      created.push(client);
      return client;
    }),
    IndexedDBStore: undefined,
  };
});

import { MatrixClient } from '../client/MatrixClient.js';
import { setActiveRefresher } from '../client/token-refresh.js';

const make = () => new MatrixClient({ homeserver: 'matrix.example', accessToken: 'at-0', userId: '@a:matrix.example' });

beforeEach(() => { created.length = 0; });
afterEach(() => setActiveRefresher(null));

describe('MatrixClient with an OIDC refresher', () => {
  const refresher = () => ({
    userId: '@a:matrix.example',
    accessToken: vi.fn(() => 'at-9'),
    refreshToken: vi.fn(() => 'rt-9'),
    refresh: vi.fn().mockResolvedValue({ accessToken: 'at-10', refreshToken: 'rt-10' }),
  });

  it('starts from the newest token and hands the SDK a refresh function', async () => {
    const r = refresher();
    setActiveRefresher(r);
    const client = make();
    const { opts } = created[0];
    expect(opts.accessToken).toBe('at-9');
    expect(opts.refreshToken).toBe('rt-9');
    expect(client.accessToken).toBe('at-9');
    await expect(opts.tokenRefreshFunction('rt-9')).resolves.toEqual({ accessToken: 'at-10', refreshToken: 'rt-10' });
    expect(r.refresh).toHaveBeenCalledWith('rt-9');
  });

  it('ends the session when the server answers invalid_grant', async () => {
    const r = refresher();
    r.refresh.mockRejectedValue(Object.assign(new Error('invalid_grant'), { httpStatus: 400, oauthError: 'invalid_grant' }));
    setActiveRefresher(r);
    make();
    const err = await created[0].opts.tokenRefreshFunction('rt-9').catch((e) => e);
    expect(err.constructor.name).toBe('TokenRefreshLogoutError');
  });

  it.each([
    ['a 500', { httpStatus: 500, oauthError: 'server_error' }],
    ['a 400 with another error code', { httpStatus: 400, oauthError: 'invalid_request' }],
    ['a 401 invalid_client', { httpStatus: 401, oauthError: 'invalid_client' }],
  ])('keeps %s retryable', async (_name, extra) => {
    const r = refresher();
    r.refresh.mockRejectedValue(Object.assign(new Error('x'), extra));
    setActiveRefresher(r);
    make();
    const err = await created[0].opts.tokenRefreshFunction('rt-9').catch((e) => e);
    expect(err.constructor.name).toBe('Error');
  });

  it('ignores the refresher for a client of another user', () => {
    setActiveRefresher(refresher());
    const other = new MatrixClient({ homeserver: 'matrix.example', accessToken: 'at-pw', userId: '@b:matrix.example' });
    const { opts } = created[0];
    expect(opts.refreshToken).toBeUndefined();
    expect(opts.tokenRefreshFunction).toBeUndefined();
    expect(opts.accessToken).toBe('at-pw');
    expect(other.accessToken).toBe('at-pw');
  });

  it('leaves a network failure as a plain error so the SDK retries', async () => {
    const r = refresher();
    r.refresh.mockRejectedValue(new Error('offline'));
    setActiveRefresher(r);
    make();
    const err = await created[0].opts.tokenRefreshFunction('rt-9').catch((e) => e);
    expect(err.constructor.name).toBe('Error');
  });
});

describe('MatrixClient without a refresher', () => {
  it('keeps the given token and passes no refresh options', () => {
    const client = make();
    expect(created[0].opts.refreshToken).toBeUndefined();
    expect(created[0].opts.tokenRefreshFunction).toBeUndefined();
    expect(client.accessToken).toBe('at-0');
  });
});
