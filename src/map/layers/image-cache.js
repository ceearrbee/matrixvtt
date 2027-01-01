/**
 * Lazy image loader for map layers and tokens, keyed by URL on the renderer.
 *
 * Caches Image objects in `mr._tokenImages` (a JS Map; insertion order
 * preserved). LRU-capped at 100 to keep long sessions from holding
 * dozens of MB of resident token portraits. Repeated access bumps the
 * URL to most-recently-used by re-inserting it.
 */

import { resolveMedia } from '../../utils/media-cache.js';
import { toast } from '../../ui/notifications.js';

const MAX_IMAGES = 100;
const failedUrls = new Set();

function fileNameOf(url) {
  const last = url.split('?')[0].split('/').filter(Boolean).pop() ?? url;
  try { return decodeURIComponent(last); } catch { return last; }
}

// The GM can fix a missing image and a player cannot. A URL is named once until it loads, not on every redraw.
function reportFailure(mr, url) {
  if (failedUrls.has(url)) return;
  failedUrls.add(url);
  if (mr.state?.isGM?.()) toast(null, `The image "${fileNameOf(url)}" failed to load.`, 'warn');
}

export function isLoaded(img) {
  return Boolean(img?.complete && img.naturalWidth > 0);
}

/** Uploaded maps come as a thumbnail, so a neighbour never loads the full file. */
const MAP_THUMBNAIL = { width: 1600, height: 1600 };
const keyOf = (url, size) => (size ? `${url}#${size.width}x${size.height}` : url);
const loadedAs = (mr, url, size) => {
  const img = mr._tokenImages.get(keyOf(url, size));
  return isLoaded(img) ? img : null;
};

/** The image of the open map: until the full one is here, the thumbnail its copy had. */
export function mapImage(mr, { image_url: url, id }) {
  const img = getOrLoadImage(mr, url, id);
  return isLoaded(img) ? img : loadedAs(mr, url, MAP_THUMBNAIL) ?? img;
}

/** The image of a map beside the open one: the full one if it is here already, else the thumbnail. */
export function copyImage(mr, { image_url: url, id }) {
  return loadedAs(mr, url) ?? getOrLoadImage(mr, url, id, MAP_THUMBNAIL);
}

/**
 * @param {any} mr
 * @param {string} url
 * @param {string} [_id]
 * @param {{ width: number, height: number }} [size] ask for a thumbnail this big in place of the full image
 */
export function getOrLoadImage(mr, url, _id, size) {
  if (!url) return null;
  const cache = mr._tokenImages;
  const key = keyOf(url, size);
  if (cache.has(key)) {
    // Bump to most-recently-used: delete + set re-inserts at the end.
    const existing = cache.get(key);
    cache.delete(key);
    cache.set(key, existing);
    return existing;
  }
  // Authenticated media resolves asynchronously, so the src may not be
  // known yet; the callback re-renders once it is.
  const src = resolveMedia(url, () => {
    const pending = cache.get(key);
    if (pending && !pending.src) pending.src = resolveMedia(url, undefined, size) || '';
    mr.render?.();
  }, size);
  const img = new Image();
  img.onload = () => { failedUrls.delete(url); mr.render?.(); };
  img.onerror = () => { reportFailure(mr, url); mr.render?.(); };
  if (src) img.src = src;
  cache.set(key, img);
  if (cache.size > MAX_IMAGES) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  return img;
}
