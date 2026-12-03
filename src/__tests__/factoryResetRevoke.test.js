/** "Clear this browser" revokes an OIDC refresh token before it wipes storage, and finishes even if the server is down. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirmed: vi.fn(),
  confirmTyped: (_message, _phrase, onConfirm) => onConfirm(),
}));

import { handleFactoryReset } from '../standalone/session.js';
import { saveAuthSession } from '../standalone/sessionStore.js';
import { MatrixClient } from '../client/MatrixClient.js';
import { setActiveRefresher } from '../client/token-refresh.js';

const OIDC = {
  clientId: 'cid', issuer: 'https://account.example/', tokenEndpoint: 'https://account.example/token',
  revocationEndpoint: 'https://account.example/revoke', refreshToken: 'rt-0',
};

function makeApp(auth) {
  return /** @type {any} */ ({ auth, win: { location: { reload: vi.fn() } } });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(MatrixClient, 'deleteStoreData').mockResolvedValue(undefined);
});
afterEach(() => {
  setActiveRefresher(null);
  vi.restoreAllMocks();
});

describe('handleFactoryReset with an OIDC session', () => {
  it('posts the revocation before localStorage is cleared', async () => {
    saveAuthSession({ homeserver: 'https://m.example', accessToken: 'at', userId: '@a:m.example', displayName: 'A', oidc: OIDC });
    let storedAtRevoke = null;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      storedAtRevoke = localStorage.length;
      return /** @type {any} */ ({ ok: true });
    });
    const app = makeApp({ userId: '@a:m.example', oidc: OIDC });

    handleFactoryReset(app);
    await vi.waitFor(() => expect(app.win.location.reload).toHaveBeenCalled());

    expect(globalThis.fetch).toHaveBeenCalledWith(OIDC.revocationEndpoint, expect.objectContaining({ method: 'POST' }));
    expect(storedAtRevoke).toBeGreaterThan(0);
    expect(localStorage.length).toBe(0);
  });

  it('still clears the browser when the revocation request fails', async () => {
    saveAuthSession({ homeserver: 'https://m.example', accessToken: 'at', userId: '@a:m.example', displayName: 'A', oidc: OIDC });
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const app = makeApp({ userId: '@a:m.example', oidc: OIDC });

    handleFactoryReset(app);
    await vi.waitFor(() => expect(app.win.location.reload).toHaveBeenCalled());
    expect(localStorage.length).toBe(0);
  });

  it('sends no request for a password session', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const app = makeApp({ userId: '@a:m.example' });
    handleFactoryReset(app);
    await vi.waitFor(() => expect(app.win.location.reload).toHaveBeenCalled());
    expect(spy).not.toHaveBeenCalled();
  });
});
