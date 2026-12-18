/**
 * Resolving `mxc://` media for a browser that has to render it.
 *
 * Matrix 1.11 moved media behind an authenticated endpoint and Synapse
 * 1.146 enforces it, so the old `/_matrix/media/v3/download/` path now
 * returns 404. The replacement wants an `Authorization` header, which
 * an `<img src>` cannot send, so media is fetched here and handed back
 * as an object URL that both `<img>` and Konva can use.
 *
 * Resolution is asynchronous the first time: `resolveMedia` returns
 * null and calls `onReady` once the blob has landed. Callers render
 * their no-image fallback until then.
 *
 * Neither transport hands the URL over directly: the standalone client
 * fetches with its access token, and a widget asks the host to fetch on
 * its behalf (MSC4039), because a widget is never given a credential
 * the media endpoint accepts. With no downloader published at all, this
 * falls back to the legacy unauthenticated URL synchronously.
 */

import { accessTokenSignal, homeserverSignal, mediaDownloaderSignal } from '../state/ui-signals.js';
import { logger } from './logger.js';

export const MEDIA_CACHE_MAX = 200;

const ALLOWED_SCHEMES = ['mxc://', 'https://', 'http://', 'blob:', 'data:image/', '/'];
const SERVER_CHARS = /^[a-zA-Z0-9.-]+$/;
const PORT_CHARS = /^[0-9]{1,5}$/;
const MEDIA_ID_CHARS = /^[a-zA-Z0-9._-]+$/;

function hasControlChars(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if ((c >= 0 && c <= 31) || c === 127) return true;
  }
  return false;
}

export function isValidMxc(url) {
  if (typeof url !== 'string' || !url.startsWith('mxc://')) return false;
  const path = url.slice(6);
  const slashIdx = path.indexOf('/');
  if (slashIdx <= 0 || slashIdx !== path.lastIndexOf('/')) return false;
  const server = path.slice(0, slashIdx);
  const mediaId = path.slice(slashIdx + 1);
  if (!mediaId || !MEDIA_ID_CHARS.test(mediaId)) return false;
  const colonIdx = server.indexOf(':');
  if (colonIdx === -1) {
    return SERVER_CHARS.test(server);
  }
  const host = server.slice(0, colonIdx);
  const port = server.slice(colonIdx + 1);
  return Boolean(host && port && SERVER_CHARS.test(host) && PORT_CHARS.test(port));
}

function hasPathTraversal(url) {
  return url.includes('/../') || url.endsWith('/..') || url.startsWith('../') || url === '..';
}

function isAllowedUrl(url) {
  if (typeof url !== 'string') return false;
  if (url.startsWith('//') || hasControlChars(url)) return false;
  if (url.startsWith('mxc://')) {
    return isValidMxc(url);
  }
  if (hasPathTraversal(url)) return false;
  for (const prefix of ALLOWED_SCHEMES) {
    if (url.startsWith(prefix)) return true;
  }
  return false;
}

/** mxc uri -> object URL, or a legacy URL when authentication is unavailable. */
const resolved = new Map();
const inFlight = new Map();

/**
 * @param {string|null|undefined} url
 * @param {() => void} [onReady] - called once, when an unresolved mxc lands
 * @param {{ width: number, height: number }} [size] - a thumbnail of this size, not the full image
 * @returns {string|null} a URL usable right now, or null while it loads
 */
export function resolveMedia(url, onReady, size) {
  if (!url) return null;
  if (typeof url !== 'string' || !isAllowedUrl(url)) return '';
  if (!url.startsWith('mxc://')) return url;

  const key = size ? `${url}#${size.width}x${size.height}` : url;
  const hit = resolved.get(key);
  if (hit) {
    resolved.delete(key);
    resolved.set(key, hit);
    return hit;
  }

  const homeserver = homeserverSignal.peek();
  const download = mediaDownloaderSignal.peek();
  if (!download) return legacyUrl(url, homeserver, size);

  const pending = inFlight.get(key);
  if (pending) {
    if (onReady) pending.push(onReady);
    return null;
  }
  inFlight.set(key, onReady ? [onReady] : []);
  fetchMedia(key, url, size, homeserver, download);
  return null;
}

// A 429 or 5xx asks us to wait. Caching the legacy URL (a 404 on a current server) would blank the image until reload.
const RETRY_DELAYS_MS = [1000, 4000];
const isBusy = (err) => err?.status === 429 || err?.status >= 500;

async function fetchMedia(key, url, size, homeserver, download, retries = 0) {
  let value;
  try {
    const blob = await download(url, size);
    if (!blob) throw new Error('media download returned nothing');
    value = URL.createObjectURL(blob);
  } catch (err) {
    if (isBusy(err) && retries < RETRY_DELAYS_MS.length) {
      // inFlight keeps its callers, so a retry does not start a second fetch and the callers hear the result.
      setTimeout(() => { if (inFlight.has(key)) fetchMedia(key, url, size, homeserver, download, retries + 1); }, RETRY_DELAYS_MS[retries]);
      return;
    }
    // A homeserver predating Matrix 1.11 has no such endpoint, and an
    // offline tab has no network. Either way the legacy URL is the best
    // remaining guess, and caching it stops a retry storm.
    logger.warn('media', 'Authenticated media failed, falling back:', err?.message || err);
    value = legacyUrl(url, homeserver, size);
  }

  resolved.set(key, value);
  evict();
  const waiting = inFlight.get(key) ?? [];
  inFlight.delete(key);
  for (const cb of waiting) cb();
}

function parts(url, homeserver) {
  const path = url.slice(6);
  const base = homeserver || `https://${path.split('/')[0]}`;
  return { base, path };
}

function legacyUrl(url, homeserver, size) {
  const { base, path } = parts(url, homeserver);
  if (size) return `${base}/_matrix/media/v3/thumbnail/${path}?width=${size.width}&height=${size.height}&method=scale`;
  return `${base}/_matrix/media/v3/download/${path}`;
}

function delayedRelease(value) {
  if (typeof value === 'string' && value.startsWith('blob:')) {
    if (globalThis.process?.env?.NODE_ENV === 'test') {
      URL.revokeObjectURL(value);
      return;
    }
    const timer = setTimeout(() => {
      URL.revokeObjectURL(value);
    }, 60_000);
    const maybeTimer = /** @type {any} */ (timer);
    if (typeof maybeTimer?.unref === 'function') maybeTimer.unref();
  }
}

function evict() {
  while (resolved.size > MEDIA_CACHE_MAX) {
    const oldest = resolved.keys().next().value;
    const value = resolved.get(oldest);
    resolved.delete(oldest);
    delayedRelease(value);
  }
}

function release(value) {
  if (typeof value === 'string' && value.startsWith('blob:')) URL.revokeObjectURL(value);
}

/**
 * Drop everything a session's media depends on: the decoded blobs and
 * the credentials that fetched them. Called on teardown so a second
 * login never serves the first one's images.
 */
export function clearMediaSession() {
  clearMediaCache();
  accessTokenSignal.value = null;
  homeserverSignal.value = null;
  mediaDownloaderSignal.value = null;
}

function clearMediaCache() {
  for (const value of resolved.values()) release(value);
  resolved.clear();
  inFlight.clear();
}

// Test-only reset compatibility alias
export const _resetMediaCache = clearMediaCache;
