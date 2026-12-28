import { describe, it, expect, afterEach } from 'vitest';
import { isOnScreen, findTourAnchor, placePopover } from '../ui/tour/tour-position.js';

const view = { width: 1000, height: 700 };
const rect = (left, top, width, height) => ({
  left, top, width, height, right: left + width, bottom: top + height,
});
const size = { width: 300, height: 150 };

describe('placePopover', () => {
  it('goes below an anchor near the top', () => {
    const p = placePopover(rect(100, 20, 200, 40), size, view);
    expect(p.placement).toBe('below');
    expect(p.top).toBeGreaterThan(60);
    expect(p.left).toBe(100);
  });

  it('goes above an anchor near the bottom', () => {
    const p = placePopover(rect(100, 640, 200, 40), size, view);
    expect(p.placement).toBe('above');
    expect(p.top + size.height).toBeLessThan(640);
  });

  it('sits inside an anchor too large to go beside', () => {
    const p = placePopover(rect(0, 0, 1000, 700), size, view);
    expect(p.placement).toBe('inside');
    expect(p.top).toBe((700 - size.height) / 2);
    expect(p.left).toBeGreaterThan(0);
  });

  it('takes a tall anchor at its foot, so what lies under it stays free', () => {
    const p = placePopover(rect(0, 50, 390, 300), size, view);
    expect(p.placement).toBe('inside');
    expect(p.top + size.height).toBeLessThan(350);
    expect(p.top).toBeGreaterThan(150);
  });

  it('keeps the popover inside the viewport horizontally', () => {
    const p = placePopover(rect(900, 20, 90, 40), size, view);
    expect(p.left + size.width).toBeLessThanOrEqual(view.width);
    expect(placePopover(rect(-50, 20, 90, 40), size, view).left).toBeGreaterThanOrEqual(0);
  });
});

describe('isOnScreen', () => {
  it('rejects an empty box and a box outside the viewport', () => {
    expect(isOnScreen(rect(10, 10, 0, 0), view)).toBe(false);
    expect(isOnScreen(rect(-400, 10, 300, 40), view)).toBe(false);
    expect(isOnScreen(rect(10, 10, 100, 40), view)).toBe(true);
  });
});

describe('findTourAnchor', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('returns null when no element carries the id', () => {
    expect(findTourAnchor(document, 'ghost')).toBeNull();
  });

  it('returns the element carrying the id', () => {
    document.body.innerHTML = '<div data-tour="map"></div>';
    const el = document.querySelector('[data-tour="map"]');
    el.getBoundingClientRect = () => /** @type {any} */ (rect(10, 10, 100, 40));
    expect(findTourAnchor(document, 'map')).toBe(el);
  });

  it('skips an element with no box', () => {
    document.body.innerHTML = '<div data-tour="map"></div>';
    expect(findTourAnchor(document, 'map')).toBeNull();
  });
});
