/**
 * ClientManager.downloadMedia with an OIDC session: a 401 means the
 * access token expired, not that the server lacks authenticated media.
 * It refreshes once and retries before the cache can settle on a fallback.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ClientManager } from '../client/ClientManager.js';
import { setActiveRefresher } from '../client/token-refresh.js';

const MXC = 'mxc://hs.example/abc';

function makeManager(token = 'at-0') {
  const cm = Object.create(ClientManager.prototype);
  cm.userId = '@a:hs.example';
  cm._client = { accessToken: token, homeserver: 'https://hs.example' };
  Object.defineProperty(cm, 'homeserver', { value: 'https://hs.example' });
  return cm;
}

function makeRefresher(overrides = {}) {
  let access = 'at-0';
  return {
    userId: '@a:hs.example',
    accessToken: () => access,
    refreshToken: () => 'rt-0',
    refresh: vi.fn(async () => { access = 'at-1'; return { accessToken: 'at-1', refreshToken: 'rt-1' }; }),
    ...overrides,
  };
}

const blob = new Blob(['x']);
const res = (status) => ({ ok: status === 200, status, blob: async () => blob });

afterEach(() => {
  setActiveRefresher(null);
  vi.restoreAllMocks();
});

describe('downloadMedia', () => {
  it('names the status of a refusal, so the cache can tell "wait" from "not here"', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(/** @type {any} */ (res(429)));
    await expect(makeManager().downloadMedia(MXC)).rejects.toMatchObject({ status: 429 });
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    const r = makeRefresher();
    setActiveRefresher(r);
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(/** @type {any} */ (res(401)))
      .mockResolvedValueOnce(/** @type {any} */ (res(200)));

    await expect(makeManager().downloadMedia(MXC)).resolves.toBe(blob);

    expect(r.refresh).toHaveBeenCalledOnce();
    expect(r.refresh).toHaveBeenCalledWith('rt-0');
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe('Bearer at-0');
    expect(fetchSpy.mock.calls[1][1].headers.Authorization).toBe('Bearer at-1');
  });

  it('passes the refresh token it started with, so the refresher can skip a duplicate exchange', async () => {
    const r = makeRefresher();
    r.refresh.mockImplementation(async (spent) => {
      // Another caller rotated first: the refresher answers from memory.
      expect(spent).toBe('rt-0');
      return { accessToken: 'at-newer', refreshToken: 'rt-newer' };
    });
    r.accessToken = () => 'at-newer';
    setActiveRefresher(r);
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(/** @type {any} */ (res(401)))
      .mockResolvedValueOnce(/** @type {any} */ (res(200)));
    await makeManager('at-old').downloadMedia(MXC);
    expect(fetchSpy.mock.calls[1][1].headers.Authorization).toBe('Bearer at-newer');
  });

  it('throws when the retry is refused too, so the cache sees a real failure', async () => {
    setActiveRefresher(makeRefresher());
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ (res(401)));
    await expect(makeManager().downloadMedia(MXC)).rejects.toThrow(/401/);
  });

  it('does not refresh on other failures', async () => {
    const r = makeRefresher();
    setActiveRefresher(r);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ (res(404)));
    await expect(makeManager().downloadMedia(MXC)).rejects.toThrow(/404/);
    expect(r.refresh).not.toHaveBeenCalled();
  });

  it('does not refresh for a password session', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ (res(401)));
    await expect(makeManager().downloadMedia(MXC)).rejects.toThrow(/401/);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it('does not use a refresher that belongs to another user', async () => {
    const r = makeRefresher({ userId: '@other:hs.example' });
    setActiveRefresher(r);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(/** @type {any} */ (res(401)));
    await expect(makeManager().downloadMedia(MXC)).rejects.toThrow(/401/);
    expect(r.refresh).not.toHaveBeenCalled();
  });
});
