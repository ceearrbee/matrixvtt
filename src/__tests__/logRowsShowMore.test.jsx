/**
 * The "Show more" button on a long system row tells assistive tech whether
 * the row is open, the same way the chat message button does.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { SynthRow } from '../ui/LogRows.jsx';
import { LOG_KINDS } from '../utils/constants.js';

afterEach(cleanup);

const entry = (over = {}) => ({
  kind: LOG_KINDS.COMBAT, html: 'a long result', text: 'a long result', ts: '10:00', eventId: '$e1', long: true, ...over,
});

function button(expanded) {
  const { container } = render(h(SynthRow, { entry: entry(), ui: {}, expanded, onToggle: vi.fn() }));
  return container.querySelector('.log-body__more');
}

describe('SynthRow show more', () => {
  it('is collapsed and labelled when closed', () => {
    const btn = button(false);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBe('Show more of this entry');
    expect(btn.textContent).toBe('Show more');
  });

  it('is expanded and labelled when open', () => {
    const btn = button(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.getAttribute('aria-label')).toBe('Show less of this entry');
    expect(btn.textContent).toBe('Show less');
  });

  it('has no button for a short row', () => {
    const { container } = render(h(SynthRow, { entry: entry({ long: false }), ui: {}, expanded: false, onToggle: vi.fn() }));
    expect(container.querySelector('.log-body__more')).toBeNull();
  });
});
