/**
 * LogRows: the trusted-markup sink, the scene chapter card and the system
 * row. What renders, which attributes and classes it carries, and what the
 * toggle button does.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { TrustedMarkup, SceneCard, SynthRow } from '../ui/LogRows.jsx';
import { LOG_KINDS } from '../utils/constants.js';

afterEach(cleanup);

const mount = (vnode) => render(vnode).container;

describe('TrustedMarkup', () => {
  it('renders the html as elements inside one span with the given class', () => {
    const host = mount(h(TrustedMarkup, { class: 'body-x', html: 'rolled <strong>17</strong>' }));
    const span = host.querySelector('span.body-x');
    expect(span.querySelector('strong').textContent).toBe('17');
    expect(span.textContent).toBe('rolled 17');
  });
});

describe('SceneCard', () => {
  const entry = (over = {}) => ({
    eventId: '$scene', sceneTitle: 'The Crypt', html: '<p>Dust falls.</p>', ts: '21:04', ...over,
  });

  it('shows the Scene eyebrow, title, body and time', () => {
    const host = mount(h(SceneCard, { entry: entry(), ui: {} }));
    expect(host.querySelector('.log-scene-card__eyebrow').textContent).toBe('Scene');
    expect(host.querySelector('.log-scene-card__title').textContent).toBe('The Crypt');
    expect(host.querySelector('.log-scene-card__body p').textContent).toBe('Dust falls.');
    expect(host.querySelector('.log-scene-card__ts').textContent).toBe('21:04');
    expect(host.querySelector('.log-scene-card').getAttribute('data-event-id')).toBe('$scene');
  });

  it('titles an unnamed scene Untitled', () => {
    const host = mount(h(SceneCard, { entry: entry({ sceneTitle: '' }), ui: {} }));
    expect(host.querySelector('.log-scene-card__title').textContent).toBe('Untitled');
  });

  it('leaves data-event-id off a local entry that has none', () => {
    const host = mount(h(SceneCard, { entry: entry({ eventId: undefined }), ui: {} }));
    expect(host.querySelector('.log-scene-card').hasAttribute('data-event-id')).toBe(false);
  });
});

describe('SynthRow', () => {
  const entry = (over = {}) => ({
    kind: LOG_KINDS.DICE, html: 'Aria rolled <b>14</b>', ts: '10:00', eventId: '$d1', long: false, ...over,
  });
  const row = (over, props = {}) =>
    mount(h(SynthRow, { entry: entry(over), ui: {}, expanded: false, onToggle: vi.fn(), ...props }));

  it('renders an aria-hidden kind icon, the body markup and the time', () => {
    const host = row();
    expect(host.querySelector('.log-icon').getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.log-body b').textContent).toBe('14');
    expect(host.querySelector('.log-ts').textContent).toBe('10:00');
    expect(host.querySelector('.log-synth-row').getAttribute('data-event-id')).toBe('$d1');
  });

  it('marks a long body, and expands it only when told to', () => {
    expect(row({ long: true }).querySelector('.log-body').className).toBe('log-body log-body--long');
    cleanup();
    const open = row({ long: true }, { expanded: true }).querySelector('.log-body');
    expect(open.classList.contains('log-body--expanded')).toBe(true);
  });

  it('never expands a short body, even when expanded is true', () => {
    const body = row({ long: false }, { expanded: true }).querySelector('.log-body');
    expect(body.className).toBe('log-body');
  });

  it('calls onToggle when the more button is pressed', () => {
    const onToggle = vi.fn();
    const host = row({ long: true }, { onToggle });
    fireEvent.click(host.querySelector('.log-body__more'));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('keeps the more button a plain button so it never submits a form', () => {
    const host = row({ long: true });
    expect(host.querySelector('.log-body__more').getAttribute('type')).toBe('button');
  });
});
