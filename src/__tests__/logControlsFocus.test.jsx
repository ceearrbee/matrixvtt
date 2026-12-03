import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { LogControls } from '../ui/LogControls.jsx';

const props = {
  search: '', filter: 'all',
  onSearchChange: () => {}, onFilterChange: () => {},
  onLoadMore: () => {}, canLoadMore: false, loading: false,
};

afterEach(cleanup);

describe('LogControls popover focus', () => {
  it('moves focus into the popover when it opens and back to the trigger on Escape', async () => {
    const { container } = render(h(LogControls, props));
    const trigger = container.querySelector('.log-controls__trigger');
    trigger.focus();
    fireEvent.click(trigger);
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement?.id).toBe('log-search');

    fireEvent.keyDown(document, { key: 'Escape' });
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement).toBe(trigger);
  });
});
