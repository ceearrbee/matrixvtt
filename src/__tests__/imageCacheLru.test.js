/**
 * Regression: _tokenImages was an unbounded Map. Long sessions could
 * accumulate hundreds of HTMLImageElement instances. Cap at 100,
 * evict oldest on overflow. Repeated access of the same URL bumps it
 * to most-recently-used.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { getOrLoadImage } from '../map/layers/image-cache.js';
import { toast } from '../ui/notifications.js';

vi.mock('../ui/notifications.js', () => ({ toast: vi.fn() }));

beforeAll(() => {
  if (!globalThis.Image) {
    globalThis.Image = class {
      constructor() { this.src = ''; }
      set src(v) { this._src = v; }
      get src() { return this._src; }
    };
  }
});

function makeMr(isGM = true) {
  return {
    _tokenImages: new Map(),
    state: { isGM: () => isGM, widgetManager: { _client: { homeserver: 'https://hs' } } },
    render: vi.fn(),
  };
}

describe('image cache LRU', () => {
  let mr;
  beforeEach(() => { mr = makeMr(); });

  it('caps at 100 entries; oldest is evicted on overflow', () => {
    for (let i = 0; i < 100; i++) getOrLoadImage(mr, `https://hs/img/${i}.png`);
    expect(mr._tokenImages.size).toBe(100);
    getOrLoadImage(mr, 'https://hs/img/100.png');
    expect(mr._tokenImages.size).toBe(100);
    expect(mr._tokenImages.has('https://hs/img/0.png')).toBe(false);
    expect(mr._tokenImages.has('https://hs/img/100.png')).toBe(true);
  });

  it('repeated access bumps a URL to most-recently-used', () => {
    for (let i = 0; i < 100; i++) getOrLoadImage(mr, `https://hs/img/${i}.png`);
    getOrLoadImage(mr, 'https://hs/img/0.png'); // re-access oldest
    getOrLoadImage(mr, 'https://hs/img/100.png'); // overflow
    expect(mr._tokenImages.has('https://hs/img/0.png')).toBe(true);
    expect(mr._tokenImages.has('https://hs/img/1.png')).toBe(false);
  });
});

describe('image cache failures', () => {
  beforeEach(() => { vi.mocked(toast).mockClear(); });

  it('names a failed image once per URL, however often it is drawn', () => {
    const mr = makeMr();
    const url = 'https://hs/img/broken.png';
    getOrLoadImage(mr, url).onerror();
    getOrLoadImage(mr, url).onerror();
    mr._tokenImages.clear();
    getOrLoadImage(mr, url).onerror();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(null, 'The image "broken.png" failed to load.', 'warn');
    expect(mr.render).toHaveBeenCalled();
  });

  it('names the file, not the query or the folders', () => {
    getOrLoadImage(makeMr(), 'https://hs/media/maps/Crypt%20Level.jpg?width=800').onerror();
    expect(toast).toHaveBeenCalledWith(null, 'The image "Crypt Level.jpg" failed to load.', 'warn');
  });

  it('names a Matrix media id, which is all the address holds', () => {
    getOrLoadImage(makeMr(), 'mxc://hs/AbC123').onerror();
    expect(toast).toHaveBeenCalledWith(null, 'The image "AbC123" failed to load.', 'warn');
  });

  it('tells only the GM, since a player cannot fix it', () => {
    getOrLoadImage(makeMr(false), 'https://hs/img/broken.png').onerror();
    expect(toast).not.toHaveBeenCalled();
  });

  it('tells again if an image that later loaded fails again', () => {
    const mr = makeMr();
    const url = 'https://hs/img/flaky.png';
    getOrLoadImage(mr, url).onerror();
    getOrLoadImage(mr, url).onload();
    mr._tokenImages.clear();
    getOrLoadImage(mr, url).onerror();
    expect(toast).toHaveBeenCalledTimes(2);
  });
});
