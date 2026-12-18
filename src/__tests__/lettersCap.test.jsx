/** Letters for one player stack up in Classic; on a phone only the newest shows, with a count of the rest. */
import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { Letters } from '../ui/table/Letters.jsx';
import { handoutsSignal } from '../state/signals.js';

const ME = '@me:m';
const ui = /** @type {any} */ ({ widgetManager: { userId: ME, roomId: '!r:m' }, openDoc: () => {} });
const letter = (id, title) => [id, { id, title, content: 'x', given_to: ME }];

afterEach(() => {
  cleanup();
  localStorage.clear();
  handoutsSignal.value = new Map();
});

function mount(titles, props = {}) {
  handoutsSignal.value = new Map(titles.map((t, i) => letter(`h-${i}`, t)));
  const { container } = render(h(Letters, { ui, ...props }));
  return {
    buttons: [...container.querySelectorAll('.letter')].map((b) => b.querySelector('.letter__title')?.textContent),
    more: container.querySelector('.letters__more')?.textContent ?? null,
  };
}

describe('Letters limit', () => {
  it('shows every letter without a limit', () => {
    expect(mount(['A', 'B', 'C'])).toEqual({ buttons: ['A', 'B', 'C'], more: null });
  });

  it('shows the newest letter and a count of the others', () => {
    expect(mount(['A', 'B', 'C'], { limit: 1 })).toEqual({ buttons: ['C'], more: 'and 2 more' });
  });

  it('has no count when the letters fit', () => {
    expect(mount(['A'], { limit: 1 })).toEqual({ buttons: ['A'], more: null });
  });
});
