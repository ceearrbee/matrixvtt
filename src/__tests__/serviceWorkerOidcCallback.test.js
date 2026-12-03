/**
 * public/sw.js must never cache, or answer from cache, a URL that carries
 * an OIDC code, state or error: the code is a one-use secret and a cached
 * copy would put it in Cache Storage and replay it on the next offline load.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sw = readFileSync(join(here, '../../public/sw.js'), 'utf8');

describe('service worker and the OIDC callback URL', () => {
  const guardAt = sw.indexOf("['code', 'state', 'error'].some");
  const navigationAt = sw.indexOf("request.mode === 'navigate'");
  const cacheFirstAt = sw.indexOf('caches.match(request).then(cached');

  it('passes a URL with code, state or error straight to the network', () => {
    expect(guardAt).toBeGreaterThan(-1);
    expect(sw.slice(guardAt, guardAt + 200)).toContain('event.respondWith(fetch(request))');
  });

  it('checks before the navigation cache and the cache-first handler', () => {
    expect(guardAt).toBeLessThan(navigationAt);
    expect(guardAt).toBeLessThan(cacheFirstAt);
  });

  it('keeps the guard on the query parameters, not the path', () => {
    expect(sw.slice(guardAt - 60, guardAt + 80)).toContain('url.searchParams.has(key)');
  });
});
