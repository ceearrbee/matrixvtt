/**
 * An unmatched search left a blank grid, and the category tabs were
 * named only by a tooltip over a pictograph.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { EmojiPicker } from '../ui/EmojiPicker.jsx';

afterEach(cleanup);

const search = (container, text) =>
  fireEvent.input(container.querySelector('.emoji-search'), { target: { value: text } });

describe('empty search', () => {
  it('says "No matches" instead of showing a blank grid', () => {
    const { container } = render(h(EmojiPicker, { onPick: () => {} }));
    search(container, 'zzzzqqqq');
    expect(container.querySelectorAll('.emoji-cell').length).toBe(0);
    const note = container.querySelector('.emoji-empty');
    expect(note.textContent).toBe('No matches');
    expect(note.getAttribute('role')).toBe('status');
  });

  it('shows no note while there are results', () => {
    const { container } = render(h(EmojiPicker, { onPick: () => {} }));
    search(container, 'fire');
    expect(container.querySelector('.emoji-empty')).toBeNull();
    expect(container.querySelector('.emoji-cell')).not.toBeNull();
  });
});

describe('category tabs', () => {
  it('each carries a written name and says which is selected', () => {
    const { container } = render(h(EmojiPicker, { onPick: () => {} }));
    const tabs = [...container.querySelectorAll('.category-tab')];
    expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual(
      ['People', 'Nature', 'Food', 'Activity', 'Travel', 'Objects', 'Symbols', 'Flags'],
    );
    expect(tabs[0].getAttribute('aria-pressed')).toBe('true');
    expect(tabs[1].getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(tabs[1]);
    expect(tabs[1].getAttribute('aria-pressed')).toBe('true');
  });
});
