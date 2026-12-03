import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { PhoneDockHandle } from '../ui/PhoneDockHandle.jsx';
import { phoneDockExpandedSignal } from '../state/ui-signals.js';
import { SWIPE_MIN_PX } from '../ui/phone-dock.js';

function Dock({ withPopup = false, withOpenRow = false }) {
  return h('div', { class: 'chronicle' }, [
    h(PhoneDockHandle, { key: 'handle' }),
    h('div', { key: 'feed', class: 'log-panel__feed' },
      withOpenRow && h('button', { class: 'log-body__more', 'aria-expanded': 'true' }, 'Show less')),
    h('input', { key: 'composer', 'aria-label': 'Message' }),
    withPopup && h('div', { key: 'pop', role: 'dialog', 'aria-label': 'Pick a speaking tone' }),
  ]);
}

const handleOf = (container) => container.querySelector('[data-phone-dock-handle]');

describe('PhoneDockHandle', () => {
  beforeEach(() => { phoneDockExpandedSignal.value = false; });
  afterEach(cleanup);

  it('is a named button that reports collapsed', () => {
    const { container } = render(h(Dock));
    const btn = handleOf(container);
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.getAttribute('type')).toBe('button');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.textContent).toContain('Chat log');
  });

  it('toggles on a tap and keeps its name', () => {
    const { container } = render(h(Dock));
    const btn = handleOf(container);
    fireEvent.click(btn);
    expect(phoneDockExpandedSignal.value).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(btn);
    expect(phoneDockExpandedSignal.value).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.textContent).toContain('Chat log');
  });

  it('expands on a swipe up and collapses on a swipe down', () => {
    const { container } = render(h(Dock));
    const btn = handleOf(container);
    fireEvent.pointerDown(btn, { clientY: 500 });
    fireEvent.pointerUp(btn, { clientY: 500 - SWIPE_MIN_PX });
    expect(phoneDockExpandedSignal.value).toBe(true);
    fireEvent.pointerDown(btn, { clientY: 300 });
    fireEvent.pointerUp(btn, { clientY: 300 + SWIPE_MIN_PX });
    expect(phoneDockExpandedSignal.value).toBe(false);
  });

  it('does not flip back when the click that follows a swipe arrives', () => {
    const { container } = render(h(Dock));
    const btn = handleOf(container);
    fireEvent.pointerDown(btn, { clientY: 500 });
    fireEvent.pointerUp(btn, { clientY: 400 });
    fireEvent.click(btn);
    expect(phoneDockExpandedSignal.value).toBe(true);
  });

  it('keeps a swipe up from collapsing an already open dock', () => {
    phoneDockExpandedSignal.value = true;
    const { container } = render(h(Dock));
    const btn = handleOf(container);
    fireEvent.pointerDown(btn, { clientY: 500 });
    fireEvent.pointerUp(btn, { clientY: 400 });
    expect(phoneDockExpandedSignal.value).toBe(true);
  });

  it('treats a small drag as a tap', () => {
    const { container } = render(h(Dock));
    const btn = handleOf(container);
    fireEvent.pointerDown(btn, { clientY: 500 });
    fireEvent.pointerUp(btn, { clientY: 500 - SWIPE_MIN_PX + 1 });
    expect(phoneDockExpandedSignal.value).toBe(false);
    fireEvent.click(btn);
    expect(phoneDockExpandedSignal.value).toBe(true);
  });

  it('a swipe never swallows a later tap', () => {
    const { container } = render(h(Dock));
    const btn = handleOf(container);
    fireEvent.pointerDown(btn, { clientY: 500 });
    fireEvent.pointerUp(btn, { clientY: 400 });
    fireEvent.pointerDown(btn, { clientY: 300 });
    fireEvent.pointerUp(btn, { clientY: 300 });
    fireEvent.click(btn);
    expect(phoneDockExpandedSignal.value).toBe(false);
  });

  it('collapses on Escape from inside the dock and returns focus to the handle', () => {
    phoneDockExpandedSignal.value = true;
    const { container } = render(h(Dock));
    const input = container.querySelector('input');
    input.focus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(phoneDockExpandedSignal.value).toBe(false);
    expect(document.activeElement).toBe(handleOf(container));
  });

  it('scrolls the feed back to the newest line on collapse', () => {
    phoneDockExpandedSignal.value = true;
    const { container } = render(h(Dock));
    const feed = container.querySelector('.log-panel__feed');
    feed.scrollTop = 80;
    fireEvent.click(handleOf(container));
    expect(feed.scrollTop).toBe(0);
  });

  it('leaves Escape to an open popup inside the dock', () => {
    phoneDockExpandedSignal.value = true;
    const { container } = render(h(Dock, { withPopup: true }));
    const input = container.querySelector('input');
    input.focus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(phoneDockExpandedSignal.value).toBe(true);
  });

  it('collapses on Escape while a log row is expanded', () => {
    phoneDockExpandedSignal.value = true;
    const { container } = render(h(Dock, { withOpenRow: true }));
    const input = container.querySelector('input');
    input.focus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(phoneDockExpandedSignal.value).toBe(false);
  });

  it('ignores Escape when focus is outside the dock', () => {
    phoneDockExpandedSignal.value = true;
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    render(h(Dock));
    outside.focus();
    fireEvent.keyDown(outside, { key: 'Escape' });
    expect(phoneDockExpandedSignal.value).toBe(true);
    outside.remove();
  });
});
