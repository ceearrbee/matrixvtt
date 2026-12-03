import { describe, it, expect, beforeEach } from 'vitest';
import {
  oidcSupport, oidcClientMetadata, parseOidcCallback, oidcErrorMessage, randomNonce,
  saveFlight, takeFlight, hasFlight, loadClientId, saveClientId, callbackMismatch, forgetOidcState,
  forgetClientId, dropAbandonedFlight,
} from '../client/oidc-helpers.js';

const MAS = {
  issuer: 'https://account.matrix.org/',
  authorization_endpoint: 'https://account.matrix.org/authorize',
  token_endpoint: 'https://account.matrix.org/oauth2/token',
  registration_endpoint: 'https://account.matrix.org/oauth2/registration',
  code_challenge_methods_supported: ['S256'],
  prompt_values_supported: ['login', 'create'],
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('oidcSupport', () => {
  it('accepts a MAS-style server and reports that it can create accounts', () => {
    expect(oidcSupport(MAS)).toEqual({ available: true, canCreate: true });
  });

  it('is available without the create prompt but cannot create', () => {
    expect(oidcSupport({ ...MAS, prompt_values_supported: ['login'] }))
      .toEqual({ available: true, canCreate: false });
  });

  it.each([
    ['registration_endpoint'],
    ['authorization_endpoint'],
    ['token_endpoint'],
  ])('is unavailable without %s', (field) => {
    expect(oidcSupport({ ...MAS, [field]: undefined }).available).toBe(false);
  });

  it('is unavailable without S256 PKCE', () => {
    expect(oidcSupport({ ...MAS, code_challenge_methods_supported: ['plain'] }).available).toBe(false);
  });

  it('is unavailable for missing metadata', () => {
    expect(oidcSupport(null)).toEqual({ available: false, canCreate: false });
  });
});

describe('oidcClientMetadata', () => {
  it('puts the redirect at app.html under the Vite base', () => {
    const m = oidcClientMetadata({ origin: 'https://ceearrbee.github.io', base: '/matrixvtt/' });
    expect(m.clientUri).toBe('https://ceearrbee.github.io/matrixvtt/');
    expect(m.redirectUris).toEqual(['https://ceearrbee.github.io/matrixvtt/app.html']);
    expect(m.clientName).toBe('MatrixVTT');
    expect(m.applicationType).toBe('web');
  });

  it('adds the trailing slash a base may lack', () => {
    expect(oidcClientMetadata({ origin: 'https://x.test', base: '/vtt' }).redirectUris)
      .toEqual(['https://x.test/vtt/app.html']);
  });

  it('defaults to the site root', () => {
    expect(oidcClientMetadata({ origin: 'https://x.test' }).redirectUris)
      .toEqual(['https://x.test/app.html']);
  });
});

describe('parseOidcCallback', () => {
  it('reads code and state', () => {
    expect(parseOidcCallback('?code=abc&state=xyz'))
      .toEqual({ kind: 'code', code: 'abc', state: 'xyz', iss: '' });
  });

  it('reads an error redirect and prefers it over a code', () => {
    expect(parseOidcCallback('?error=access_denied&error_description=No&state=s'))
      .toEqual({ kind: 'error', error: 'access_denied', description: 'No', state: 's', iss: '' });
  });

  it('reads the issuer identifier when the server sends one', () => {
    expect(parseOidcCallback('?code=a&state=s&iss=https%3A%2F%2Faccount.example%2F').iss)
      .toBe('https://account.example/');
  });

  it('ignores a bare error on some other URL, since a real callback carries state', () => {
    expect(parseOidcCallback('?error=oops')).toBeNull();
  });

  it.each([[''], ['?code=abc'], ['?state=xyz'], ['?error=x'], ['?join=%23room%3Ax.org']])(
    'returns null for %j', (search) => {
      expect(parseOidcCallback(search)).toBeNull();
    },
  );

  it('words a cancelled sign-in plainly', () => {
    expect(oidcErrorMessage({ error: 'access_denied', description: '' })).toBe('Sign-in was cancelled.');
    expect(oidcErrorMessage({ error: 'server_error', description: 'down' })).toContain('down');
  });
});

const FLIGHT = {
  issuer: 'https://a/', tokenEndpoint: 'https://a/token', revocationEndpoint: 'https://a/revoke', state: 'st-1',
};

describe('flight record', () => {
  it('round-trips once, with its state and revocation endpoint, and is consumed by take', () => {
    saveFlight(FLIGHT);
    expect(hasFlight()).toBe(true);
    expect(takeFlight()).toEqual(FLIGHT);
    expect(hasFlight()).toBe(false);
    expect(takeFlight()).toBeNull();
  });

  it('rejects a malformed record', () => {
    sessionStorage.setItem('mxvtt:oidc-in-flight', '{"issuer":1}');
    expect(takeFlight()).toBeNull();
  });

  it('rejects a record saved without a state to compare', () => {
    saveFlight({ issuer: 'https://a/', tokenEndpoint: 'https://a/token' });
    expect(takeFlight()).toBeNull();
  });
});

describe('callbackMismatch', () => {
  const cb = (extra = {}) => ({ kind: 'code', code: 'c', state: 'st-1', iss: '', ...extra });

  it('accepts a callback with the state this tab sent', () => {
    expect(callbackMismatch(cb(), FLIGHT)).toBe('');
  });

  it('accepts an error callback with the right state, so the user sees the real error', () => {
    expect(callbackMismatch(cb({ kind: 'error', error: 'access_denied' }), FLIGHT)).toBe('');
  });

  it('refuses a callback with another state', () => {
    expect(callbackMismatch(cb({ state: 'forged' }), FLIGHT)).toMatch(/does not match/);
  });

  it('refuses an error callback with another state', () => {
    expect(callbackMismatch(cb({ kind: 'error', state: 'forged' }), FLIGHT)).toMatch(/does not match/);
  });

  it('refuses a callback when no sign-in was started', () => {
    expect(callbackMismatch(cb(), null)).toMatch(/No sign-in was started/);
  });

  it('refuses an iss that names a different issuer', () => {
    expect(callbackMismatch(cb({ iss: 'https://evil.example/' }), FLIGHT)).toMatch(/different server/);
  });

  it('refuses a callback without iss when the server promised to send it', () => {
    expect(callbackMismatch(cb(), { ...FLIGHT, issRequired: true })).toMatch(/different server/);
    expect(callbackMismatch(cb({ iss: FLIGHT.issuer }), { ...FLIGHT, issRequired: true })).toBe('');
  });

  it('accepts an iss that differs from the issuer only by a trailing slash', () => {
    expect(callbackMismatch(cb({ iss: 'https://a' }), FLIGHT)).toBe('');
  });
});

describe('forgetOidcState', () => {
  it('removes the SDK entry for that state and leaves others', () => {
    sessionStorage.setItem('mx_oidc_st-1', 'pkce');
    sessionStorage.setItem('mx_oidc_other', 'pkce');
    forgetOidcState('st-1');
    expect(sessionStorage.getItem('mx_oidc_st-1')).toBeNull();
    expect(sessionStorage.getItem('mx_oidc_other')).toBe('pkce');
  });
});

describe('client id cache', () => {
  it('reuses the id for the same issuer and redirect', () => {
    saveClientId('https://a/', 'https://x/app.html', 'cid-1');
    expect(loadClientId('https://a/', 'https://x/app.html')).toBe('cid-1');
  });

  it('forgets the id when the redirect URI changes', () => {
    saveClientId('https://a/', 'https://x/app.html', 'cid-1');
    expect(loadClientId('https://a/', 'https://y/app.html')).toBeNull();
  });

  it('returns null for an unknown issuer', () => {
    expect(loadClientId('https://b/', 'https://x/app.html')).toBeNull();
  });

  it('forgets one issuer and keeps the others', () => {
    saveClientId('https://a/', 'https://x/app.html', 'cid-1');
    saveClientId('https://b/', 'https://x/app.html', 'cid-2');
    forgetClientId('https://a/');
    expect(loadClientId('https://a/', 'https://x/app.html')).toBeNull();
    expect(loadClientId('https://b/', 'https://x/app.html')).toBe('cid-2');
  });
});

describe('dropAbandonedFlight', () => {
  it('drops a sign-in that never came back and the client id it used', () => {
    saveClientId('https://a/', 'https://x/app.html', 'cid-1');
    saveFlight({ issuer: 'https://a/', tokenEndpoint: 'https://a/token', state: 'st' });
    dropAbandonedFlight();
    expect(hasFlight()).toBe(false);
    expect(loadClientId('https://a/', 'https://x/app.html')).toBeNull();
  });

  it('does nothing when no sign-in is pending', () => {
    saveClientId('https://a/', 'https://x/app.html', 'cid-1');
    dropAbandonedFlight();
    expect(loadClientId('https://a/', 'https://x/app.html')).toBe('cid-1');
  });
});

describe('randomNonce', () => {
  it('is 32 hex characters and differs per call', () => {
    const a = randomNonce();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomNonce()).not.toBe(a);
  });
});
