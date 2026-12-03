import { describe, it, expect, vi, afterEach } from 'vitest';
import { inviteServer, guestNameError, guestErrorMessage, joinAsGuest, GUEST_WARNING } from '../standalone/guest-join.js';
import { getActiveRefresher, setActiveRefresher } from '../client/token-refresh.js';

afterEach(() => setActiveRefresher(null));

describe('inviteServer', () => {
  it.each([
    [{ target: '#game:example.org', via: [] }, 'https://example.org'],
    [{ target: '!abc:hs.example', via: ['other.org'] }, 'https://hs.example'],
    [{ target: '!hashonly', via: ['via.example'] }, 'https://via.example'],
    [{ target: '!hashonly', via: [] }, ''],
    [null, ''],
  ])('%j -> %j', (invite, expected) => {
    expect(inviteServer(invite)).toBe(expected);
  });
});

describe('guestNameError', () => {
  it('asks for a name', () => expect(guestNameError('')).toMatch(/name/i));
  it('caps the length at 40', () => {
    expect(guestNameError('x'.repeat(41))).toMatch(/40/);
    expect(guestNameError('x'.repeat(40))).toBe('');
  });
});

describe('guestErrorMessage', () => {
  it('says plainly when the server refuses guests', () => {
    expect(guestErrorMessage({ errcode: 'M_GUEST_ACCESS_FORBIDDEN' })).toMatch(/does not allow guests/);
    expect(guestErrorMessage({ httpStatus: 403 })).toMatch(/does not allow guests/);
  });
  it('names rate limits and falls back to a generic line', () => {
    expect(guestErrorMessage({ data: { errcode: 'M_LIMIT_EXCEEDED' } })).toMatch(/busy/);
    expect(guestErrorMessage(new Error('x'))).toMatch(/Could not join as a guest/);
  });
});

describe('GUEST_WARNING', () => {
  it('names both limits in plain words', () => {
    expect(GUEST_WARNING).toMatch(/sign out/i);
    expect(GUEST_WARNING).toMatch(/cannot upload images/i);
  });
});

function makeApp() {
  const MatrixClient = /** @type {any} */ (vi.fn(function (opts) { Object.assign(this, opts); }));
  MatrixClient.discoverHomeserver = vi.fn().mockResolvedValue('https://matrix-client.example.org');
  MatrixClient.registerGuest = vi.fn().mockResolvedValue({ access_token: 'guest-tok', user_id: '@guest1:example.org' });
  return { MatrixClient, completeLogin: vi.fn() };
}

describe('joinAsGuest', () => {
  it('registers on the room server and completes the login as a guest', async () => {
    const app = makeApp();
    await joinAsGuest(app, { invite: { target: '#game:example.org', via: [] }, displayName: '  Ana  ' });

    expect(app.MatrixClient.discoverHomeserver).toHaveBeenCalledWith('https://example.org');
    expect(app.MatrixClient.registerGuest).toHaveBeenCalledWith('https://matrix-client.example.org', 'Ana');
    expect(app.completeLogin).toHaveBeenCalledWith(expect.objectContaining({
      homeserver: 'https://matrix-client.example.org',
      accessToken: 'guest-tok',
      userId: '@guest1:example.org',
      displayName: 'Ana',
      guest: true,
    }));
  });

  it('drops a stale OIDC refresher so the guest token is never swapped out', async () => {
    setActiveRefresher({ accessToken: () => 'old', refreshToken: () => 'r', refresh: vi.fn() });
    await joinAsGuest(makeApp(), { invite: { target: '#g:example.org', via: [] }, displayName: 'Ana' });
    expect(getActiveRefresher()).toBeNull();
  });

  it('rejects without calling the server when the invite names none', async () => {
    const app = makeApp();
    await expect(joinAsGuest(app, { invite: { target: '!x', via: [] }, displayName: 'Ana' })).rejects.toBeTruthy();
    expect(app.MatrixClient.registerGuest).not.toHaveBeenCalled();
  });

  it('passes a refused registration up and logs nobody in', async () => {
    const app = makeApp();
    app.MatrixClient.registerGuest.mockRejectedValue({ errcode: 'M_GUEST_ACCESS_FORBIDDEN' });
    await expect(joinAsGuest(app, { invite: { target: '#g:matrix.org', via: [] }, displayName: 'Ana' }))
      .rejects.toMatchObject({ errcode: 'M_GUEST_ACCESS_FORBIDDEN' });
    expect(app.completeLogin).not.toHaveBeenCalled();
  });
});
