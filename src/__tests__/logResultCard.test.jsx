/**
 * LogResultCard: one combat result with its sentence, time and ids. The
 * sentence comes from describeCard and goes in as text.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { LogResultCard } from '../ui/LogResultCard.jsx';

afterEach(cleanup);

const card = (over = {}) => ({
  actionId: 'a1', entry: { eventId: '$e1', ts: '10:05' }, ...over,
});
const mount = (c, text) => render(h(LogResultCard, { card: c, text })).container.firstElementChild;

describe('LogResultCard', () => {
  it('shows the lead and the detail after a colon, with the time and an aria-hidden icon', () => {
    const el = mount(card(), { lead: 'Ireena hits Zombie', detail: '14, hit, 8 damage' });
    expect(el.querySelector('.log-result-card__lead').textContent).toBe('Ireena hits Zombie');
    expect(el.querySelector('.log-result-card__detail').textContent).toBe(': 14, hit, 8 damage');
    expect(el.querySelector('.log-ts').textContent).toBe('10:05');
    expect(el.querySelector('.log-icon').getAttribute('aria-hidden')).toBe('true');
  });

  it('carries the action id and event id as data attributes', () => {
    const el = mount(card(), { lead: 'x', detail: '' });
    expect(el.getAttribute('data-action-id')).toBe('a1');
    expect(el.getAttribute('data-event-id')).toBe('$e1');
  });

  it('leaves out the detail span when there is no detail', () => {
    const el = mount(card(), { lead: 'Ireena misses', detail: '' });
    expect(el.querySelector('.log-result-card__detail')).toBeNull();
    expect(el.querySelector('.log-result-card__text').textContent).toBe('Ireena misses');
  });

  it('leaves data-event-id off a local entry that has none', () => {
    const el = mount(card({ entry: { ts: '10:05' } }), { lead: 'x', detail: '' });
    expect(el.hasAttribute('data-event-id')).toBe(false);
  });

  it('renders the sentence as text, never as markup', () => {
    const el = mount(card(), { lead: '<b>bold</b>', detail: '<i>it</i>' });
    expect(el.querySelector('b')).toBeNull();
    expect(el.querySelector('i')).toBeNull();
    expect(el.textContent).toContain('<b>bold</b>');
  });
});
