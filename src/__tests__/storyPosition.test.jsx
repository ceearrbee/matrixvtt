/** Where the notebook lies: beside the map or below it, by width until the user chooses. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { storyPositionSignal } from '../state/ui-signals.js';
import { applyAccessibilitySettings, getAccessibilitySettings } from '../ui/settings-helpers.js';
import { storyPosition } from '../ui/table/story-position.js';
import { Notebook } from '../ui/table/Notebook.jsx';

vi.mock('../ui/LogContainer.jsx', async () => {
  const { LogControls } = await import('../ui/LogControls.jsx');
  return { LogContainer: ({ move }) => h(LogControls, { search: '', filter: 'all', onSearchChange: () => {}, onFilterChange: () => {}, onLoadMore: () => {}, canLoadMore: false, loading: false, move }) };
});
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('textarea', { 'aria-label': 'Message' }) }));
vi.mock('../ui/index-sections.js', () => ({ ScenesDrawer: () => null, JournalDrawer: () => null }));

const openMenu = ({ getByLabelText }) => fireEvent.click(getByLabelText('Open log filters'));
const ui = { state: { settings: {}, isGM: () => true }, widgetManager: {} };

beforeEach(() => { localStorage.clear(); storyPositionSignal.value = null; });
afterEach(cleanup);

describe('story position', () => {
  it('follows the width until something is chosen', () => {
    expect(storyPosition(null, true)).toBe('side');
    expect(storyPosition(null, false)).toBe('bottom');
    expect(storyPosition('bottom', true)).toBe('bottom');
    expect(storyPosition('side', false)).toBe('side');
  });

  it('stores the choice, and a half-written message survives it', () => {
    const view = render(h(Notebook, { ui, open: false, position: 'side' }));
    const { getByText, getByLabelText, queryByText, rerender } = view;
    const draft = getByLabelText('Message');
    draft.value = 'half';
    openMenu(view);
    fireEvent.click(getByText('Move to bottom'));
    expect(queryByText('Move to bottom')).toBeNull();
    expect(document.activeElement).toBe(getByLabelText('Open log filters'));
    expect(storyPositionSignal.value).toBe('bottom');
    expect(getAccessibilitySettings().story_position).toBe('bottom');
    rerender(h(Notebook, { ui, open: false, position: 'bottom' }));
    expect(getByLabelText('Message')).toBe(draft);
    openMenu(view);
    expect(getByText('Move to side')).toBeTruthy();
  });

  it('comes back after a reload, and ignores a value it does not know', () => {
    localStorage.setItem('vtt:accessibility', JSON.stringify({ story_position: 'bottom' }));
    applyAccessibilitySettings();
    expect(storyPositionSignal.value).toBe('bottom');
    localStorage.setItem('vtt:accessibility', JSON.stringify({ story_position: 'left' }));
    applyAccessibilitySettings();
    expect(storyPositionSignal.value).toBeNull();
  });

  it('has no button on a phone or while the book lies open', () => {
    const view = render(h(Notebook, { ui, open: false, phone: true, position: 'side' }));
    const { queryByText, rerender } = view;
    openMenu(view);
    expect(queryByText(/^Move to/)).toBeNull();
    rerender(h(Notebook, { ui, open: true, position: 'side' }));
    expect(queryByText(/^Move to/)).toBeNull();
  });
});
