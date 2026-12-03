// When the tour ends, focus lands on the last step's element, or on the
// main region when that element is gone, so a keyboard reader is not left
// on a removed button.
import { describe, it, expect, afterEach } from 'vitest';
import { focusTourEnd } from '../ui/tour/tour-focus.js';

const html = (markup) => { document.body.innerHTML = markup; };
const $ = (selector) => document.querySelector(selector);

afterEach(() => { document.body.innerHTML = ''; });

describe('focusTourEnd', () => {
  it('focuses an anchor that is itself a control', () => {
    html('<button data-tour="menu">Menu</button>');
    focusTourEnd($('[data-tour="menu"]'));
    expect(document.activeElement).toBe($('button'));
  });

  it('focuses the first control inside a plain anchor', () => {
    html('<div data-tour="composer"><textarea></textarea></div>');
    focusTourEnd($('[data-tour="composer"]'));
    expect(document.activeElement).toBe($('textarea'));
  });

  it('focuses an anchor that declares its own tabindex before its children', () => {
    html('<div data-tour="map" tabindex="-1"><button>Collapse</button></div>');
    focusTourEnd($('[data-tour="map"]'));
    expect(document.activeElement).toBe($('[data-tour="map"]'));
  });

  it('makes an anchor with no control focusable', () => {
    html('<div data-tour="companion"></div>');
    focusTourEnd($('[data-tour="companion"]'));
    expect(document.activeElement).toBe($('[data-tour="companion"]'));
  });

  it('falls back to the main region when the anchor is gone', () => {
    html('<main id="main-content"></main>');
    focusTourEnd(null);
    expect(document.activeElement).toBe($('#main-content'));
    const detached = document.createElement('button');
    focusTourEnd(detached);
    expect(document.activeElement).toBe($('#main-content'));
  });

  it('does nothing when there is nowhere to go', () => {
    expect(() => focusTourEnd(null)).not.toThrow();
  });
});
