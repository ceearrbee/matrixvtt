/**
 * MatrixClient wiring for OIDC sessions: every client built while an
 * OIDC refresher is active refreshes through it and always reads the
 * newest access token. Password sessions get neither.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const created = [];

vi.mock('matrix-js-sdk', () => {
  return {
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
    clientId: 'cid',
    accessToken: vi.fn(() => 'at-9'),
    refreshToken: vi.fn(() => 'rt-9'),
    refresh: vi.fn().mockResolvedValue({ accessToken: 'at-10', refreshToken: 'rt-10' }),
  });

  it('starts from the newest token and gives the SDK what it needs to refresh', () => {
    const r = refresher();
    setActiveRefresher(r);
    const client = make();
    const { opts } = created[0];
    expect(opts.accessToken).toBe('at-9');
    expect(opts.refreshToken).toBe('rt-9');
    expect(opts.oauthClientId).toBe('cid');
    expect(typeof opts.fetchFn).toBe('function');
    expect(client.accessToken).toBe('at-9');
  });

  it('answers the SDK refresh grant from the shared refresher', async () => {
    const r = refresher();
    setActiveRefresher(r);
    make();
    const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: 'rt-9' });
    const res = await created[0].opts.fetchFn('https://account.example/token', { method: 'POST', body });
    expect(r.refresh).toHaveBeenCalledWith('rt-9');
    expect(await res.json()).toMatchObject({ access_token: 'at-10', refresh_token: 'rt-10' });
  });

  it('ignores the refresher for a client of another user', () => {
    setActiveRefresher(refresher());
    const other = new MatrixClient({ homeserver: 'matrix.example', accessToken: 'at-pw', userId: '@b:matrix.example' });
    const { opts } = created[0];
    expect(opts.refreshToken).toBeUndefined();
    expect(opts.oauthClientId).toBeUndefined();
    expect(opts.fetchFn).toBeUndefined();
    expect(opts.accessToken).toBe('at-pw');
    expect(other.accessToken).toBe('at-pw');
  });
});

describe('MatrixClient without a refresher', () => {
  it('keeps the given token and passes no refresh options', () => {
    const client = make();
    expect(created[0].opts.refreshToken).toBeUndefined();
    expect(created[0].opts.oauthClientId).toBeUndefined();
    expect(created[0].opts.fetchFn).toBeUndefined();
    expect(client.accessToken).toBe('at-0');
  });
});
