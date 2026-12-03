import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { PhoneDockHandle } from '../ui/PhoneDockHandle.jsx';
import { phoneDockExpandedSignal } from '../state/ui-signals.js';

function Dock() {
  return h('div', { class: 'chronicle' }, [
    h(PhoneDockHandle, { key: 'handle' }),
    h('div', { key: 'feed', class: 'log-panel__feed' },
      h('button', { class: 'log-body__more' }, 'Show more')),
    h('input', { key: 'composer', 'aria-label': 'Message' }),
  ]);
}

describe('phone dock focus', () => {
  beforeEach(() => { phoneDockExpandedSignal.value = false; });
  afterEach(cleanup);

  it('expands the dock when keyboard focus enters a log row while collapsed', () => {
    const { container } = render(h(Dock));
    container.querySelector('.log-body__more').focus();
    expect(phoneDockExpandedSignal.value).toBe(true);
  });

  it('leaves the dock alone when focus lands on the handle or the composer', () => {
    const { container } = render(h(Dock));
    container.querySelector('[data-phone-dock-handle]').focus();
    container.querySelector('input').focus();
    expect(phoneDockExpandedSignal.value).toBe(false);
  });

  it('does not expand under a finger, which would move the row before the tap lands', () => {
    const { container } = render(h(Dock));
    const row = container.querySelector('.log-body__more');
    fireEvent.pointerDown(row);
    row.focus();
    expect(phoneDockExpandedSignal.value).toBe(false);
  });

  it('expands again for the keyboard after a tap', () => {
    const { container } = render(h(Dock));
    const row = container.querySelector('.log-body__more');
    fireEvent.pointerDown(row);
    fireEvent.keyDown(row, { key: 'Tab' });
    row.focus();
    expect(phoneDockExpandedSignal.value).toBe(true);
  });

  it('keeps the handle reachable: Escape from an expanded row collapses and refocuses it', () => {
    const { container } = render(h(Dock));
    const row = container.querySelector('.log-body__more');
    act(() => row.focus());
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(phoneDockExpandedSignal.value).toBe(false);
    expect(document.activeElement).toBe(container.querySelector('[data-phone-dock-handle]'));
  });
});
