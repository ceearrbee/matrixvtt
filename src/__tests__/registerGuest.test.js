/** homeserver.registerGuest: kind=guest registration, then a best-effort display name. */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const clients = [];
let profileFails = false;
vi.mock('matrix-js-sdk', () => ({
  createClient: vi.fn((opts) => {
    const c = {
      opts,
      registerGuest: vi.fn().mockResolvedValue({ user_id: '@guest:hs.example', access_token: 'gt', device_id: 'D' }),
      setDisplayName: vi.fn(() => (profileFails ? Promise.reject(new Error('M_GUEST_ACCESS_FORBIDDEN')) : Promise.resolve({}))),
    };
    clients.push(c);
    return c;
  }),
}));

import { registerGuest } from '../client/homeserver.js';

beforeEach(() => { clients.length = 0; profileFails = false; });

describe('registerGuest', () => {
  it('registers on the server and sets the display name with the guest token', async () => {
    const out = await registerGuest('hs.example', 'Ana');
    expect(clients[0].opts.baseUrl).toBe('https://hs.example');
    expect(clients[0].registerGuest).toHaveBeenCalledWith({});
    expect(clients[1].opts.accessToken).toBe('gt');
    expect(clients[1].setDisplayName).toHaveBeenCalledWith('Ana');
    expect(out).toEqual({ access_token: 'gt', user_id: '@guest:hs.example' });
  });

  it('still succeeds when the server refuses a guest profile', async () => {
    profileFails = true;
    await expect(registerGuest('hs.example', 'Ana')).resolves.toMatchObject({ access_token: 'gt' });
    expect(clients[1].setDisplayName).toHaveBeenCalled();
  });

  it('throws when the server refuses guest registration', async () => {
    const sdk = await import('matrix-js-sdk');
    /** @type {any} */ (sdk.createClient).mockReturnValueOnce({
      registerGuest: vi.fn().mockRejectedValue({ errcode: 'M_GUEST_ACCESS_FORBIDDEN' }),
    });
    await expect(registerGuest('matrix.org', 'Ana')).rejects.toMatchObject({ errcode: 'M_GUEST_ACCESS_FORBIDDEN' });
  });
});
