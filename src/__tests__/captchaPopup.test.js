import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  captchaFallbackUrl, waitForCaptcha, CAPTCHA_POPUP_BLOCKED, CAPTCHA_POPUP_CLOSED,
} from '../standalone/captcha-popup.js';

function makeWin(popup) {
  const listeners = new Set();
  return {
    open: vi.fn(() => popup),
    addEventListener: vi.fn((type, fn) => { if (type === 'message') listeners.add(fn); }),
    removeEventListener: vi.fn((type, fn) => { if (type === 'message') listeners.delete(fn); }),
    post(event) { for (const fn of [...listeners]) fn(event); },
    listenerCount: () => listeners.size,
  };
}

const HS = 'https://hs.example';
const DASHES = new RegExp('[\\u2013\\u2014]');

afterEach(() => vi.useRealTimers());

describe('captchaFallbackUrl', () => {
  it('points at the recaptcha fallback page with the session', () => {
    expect(captchaFallbackUrl(HS, 'sess1'))
      .toBe('https://hs.example/_matrix/client/v3/auth/m.login.recaptcha/fallback/web?session=sess1');
  });

  it('drops a trailing slash and escapes the session', () => {
    expect(captchaFallbackUrl('https://hs.example/', 'a b&c'))
      .toBe('https://hs.example/_matrix/client/v3/auth/m.login.recaptcha/fallback/web?session=a%20b%26c');
  });
});

describe('waitForCaptcha', () => {
  it('opens the fallback page and resolves on authDone from the homeserver origin', async () => {
    const popup = { closed: false, close: vi.fn() };
    const win = makeWin(popup);
    const done = waitForCaptcha({ homeserver: HS, session: 's1', win });
    expect(win.open.mock.calls[0][0]).toContain('/auth/m.login.recaptcha/fallback/web?session=s1');
    win.post({ origin: HS, data: 'authDone' });
    await expect(done).resolves.toBeUndefined();
    expect(popup.close).toHaveBeenCalled();
    expect(win.listenerCount()).toBe(0);
  });

  it('matches the origin of a homeserver URL that carries a path', async () => {
    const win = makeWin({ closed: false, close: vi.fn() });
    const done = waitForCaptcha({ homeserver: 'https://hs.example/matrix/', session: 's1', win });
    win.post({ origin: 'https://hs.example', data: 'authDone' });
    await expect(done).resolves.toBeUndefined();
  });

  it('ignores authDone from any other origin and other message data', async () => {
    vi.useFakeTimers();
    const popup = { closed: false, close: vi.fn() };
    const win = makeWin(popup);
    const settled = vi.fn();
    const done = waitForCaptcha({ homeserver: HS, session: 's1', win }).then(settled, settled);
    win.post({ origin: 'https://evil.example', data: 'authDone' });
    win.post({ origin: HS, data: 'something else' });
    await vi.advanceTimersByTimeAsync(100);
    expect(settled).not.toHaveBeenCalled();
    popup.closed = true;
    await vi.advanceTimersByTimeAsync(1000);
    await done;
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('rejects with plain text when the browser blocks the popup', async () => {
    const win = makeWin(null);
    await expect(waitForCaptcha({ homeserver: HS, session: 's1', win }))
      .rejects.toThrow(CAPTCHA_POPUP_BLOCKED);
    expect(win.listenerCount()).toBe(0);
  });

  it('rejects when the popup opens already closed', async () => {
    const win = makeWin({ closed: true, close: vi.fn() });
    await expect(waitForCaptcha({ homeserver: HS, session: 's1', win }))
      .rejects.toThrow(CAPTCHA_POPUP_BLOCKED);
  });

  it('rejects with plain text when the user closes the popup, and stops polling', async () => {
    vi.useFakeTimers();
    const popup = { closed: false, close: vi.fn() };
    const win = makeWin(popup);
    const done = waitForCaptcha({ homeserver: HS, session: 's1', win });
    const caught = done.catch((e) => e);
    popup.closed = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect((await caught).message).toBe(CAPTCHA_POPUP_CLOSED);
    expect(win.listenerCount()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the poll timer after success', async () => {
    vi.useFakeTimers();
    const win = makeWin({ closed: false, close: vi.fn() });
    const done = waitForCaptcha({ homeserver: HS, session: 's1', win });
    win.post({ origin: HS, data: 'authDone' });
    await done;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the error text free of dashes', () => {
    expect(`${CAPTCHA_POPUP_BLOCKED}${CAPTCHA_POPUP_CLOSED}`).not.toMatch(DASHES);
  });
});
