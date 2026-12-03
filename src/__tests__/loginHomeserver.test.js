import { describe, it, expect } from 'vitest';
import { homeserverForLogin, loginErrorWithServer, DEFAULT_HOMESERVER } from '../standalone/auth.js';

describe('homeserverForLogin', () => {
  it('uses the server named in a full Matrix ID when the field is left at the default', () => {
    expect(homeserverForLogin(DEFAULT_HOMESERVER, '@ana:example.org')).toBe('https://example.org');
  });

  it('keeps a homeserver the user typed', () => {
    expect(homeserverForLogin('https://hs.example.net', '@ana:example.org')).toBe('https://hs.example.net');
  });

  it('keeps the default for a bare username', () => {
    expect(homeserverForLogin(DEFAULT_HOMESERVER, 'ana')).toBe('https://matrix.org');
  });

  it('returns null when nothing names a server', () => {
    expect(homeserverForLogin('', 'ana')).toBeNull();
  });
});

describe('loginErrorWithServer', () => {
  const forbidden = 'Wrong username or password. Check your details and try again.';

  it('names the server it tried when a bare username is refused', () => {
    expect(loginErrorWithServer(forbidden, { errcode: 'M_FORBIDDEN' }, 'ana', 'https://matrix.org'))
      .toBe(`${forbidden} MatrixVTT tried matrix.org. If your account is on another server, sign in as @name:your.server.`);
  });

  it('leaves the message alone when the username named its server', () => {
    expect(loginErrorWithServer(forbidden, { errcode: 'M_FORBIDDEN' }, '@ana:example.org', 'https://example.org'))
      .toBe(forbidden);
  });

  it('leaves other errors alone', () => {
    expect(loginErrorWithServer('Rate limited.', { errcode: 'M_LIMIT_EXCEEDED' }, 'ana', 'https://matrix.org'))
      .toBe('Rate limited.');
  });
});
