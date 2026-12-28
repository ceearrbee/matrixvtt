import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { FloatingPopup } from '../ui/popups/FloatingPopup.jsx';

describe('FloatingPopup anchor positioning', () => {
  let anchor;

  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    anchor = document.createElement('button');
    anchor.getBoundingClientRect = vi.fn(() => ({
      left: 20, top: 100, right: 180, bottom: 132, width: 160, height: 32,
      x: 20, y: 100, toJSON() {},
    }));
    document.body.appendChild(anchor);
  });

  afterEach(() => {
    cleanup();
    anchor?.remove();
  });

  it('anchors below the trigger with bottom-start placement on desktop', () => {
    render(h(FloatingPopup, {
      open: true, name: 'test-anchor', title: 'Menu', onClose: vi.fn(),
      anchorRef: { current: anchor }, placement: 'bottom-start',
    }, h('div', null, 'body')));
    const popup = /** @type {HTMLElement} */ (document.querySelector('[data-floating-popup="test-anchor"]'));
    expect(popup.getAttribute('data-anchored')).toBe('true');
    expect(popup.style.left).toBe('20px');
    expect(popup.style.top).toBe('138px');
  });

  it('anchors above and right-aligned with top-end placement and clamps to viewport', () => {
    anchor.getBoundingClientRect = vi.fn(() => ({
      left: 1100, top: 600, right: 1260, bottom: 632, width: 160, height: 32,
      x: 1100, y: 600, toJSON() {},
    }));
    render(h(FloatingPopup, {
      open: true, name: 'test-top-end', title: 'Options', onClose: vi.fn(),
      anchorRef: { current: anchor }, placement: 'top-end',
    }, h('div', null, 'body')));
    const popup = /** @type {HTMLElement} */ (document.querySelector('[data-floating-popup="test-top-end"]'));
    expect(popup.getAttribute('data-anchored')).toBe('true');
    expect(popup.style.right).toBe('20px');
    expect(popup.style.bottom).toBe('206px');
  });

  it('does not apply inline anchor styles on mobile widths', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    render(h(FloatingPopup, {
      open: true, name: 'test-mobile', title: 'Menu', onClose: vi.fn(),
      anchorRef: { current: anchor }, placement: 'bottom-start',
    }, h('div', null, 'body')));
    const popup = /** @type {HTMLElement} */ (document.querySelector('[data-floating-popup="test-mobile"]'));
    expect(popup.getAttribute('data-anchored')).toBeNull();
    expect(popup.style.left).toBe('');
  });
});
