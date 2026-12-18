// The tour is an anchored popover: it walks the steps whose element is
// on screen, ends on Escape or Skip, and keeps focus inside the popover.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { Tour } from '../ui/tour/Tour.jsx';

const STEPS = [
  { anchor: 'a', title: 'First stop', body: 'About the first thing.' },
  { anchor: 'b', title: 'Second stop', body: 'About the second thing.' },
  { anchor: 'c', title: 'Third stop', body: 'About the third thing.' },
];

function addAnchor(id, box = { left: 20, top: 20, width: 100, height: 40 }) {
  const el = document.createElement('div');
  el.setAttribute('data-tour', id);
  el.getBoundingClientRect = () => /** @type {any} */ ({
    ...box, right: box.left + box.width, bottom: box.top + box.height,
  });
  document.body.appendChild(el);
  return el;
}

const popover = () => document.querySelector('.tour-popover');
const button = (label) => [...popover().querySelectorAll('button')].find((b) => b.textContent === label);
const title = () => popover().querySelector('.tour-popover__title').textContent;

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

function start(steps = STEPS) {
  const onEnd = vi.fn();
  render(h(Tour, { steps, onEnd }));
  return onEnd;
}

describe('Tour', () => {
  it('shows the first step with its count, body and controls', () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    start();
    expect(title()).toBe('First stop');
    expect(popover().textContent).toContain('About the first thing.');
    expect(popover().querySelector('.tour-popover__count').textContent).toBe('1 of 3');
    expect(button('Next')).toBeTruthy();
    expect(button('Skip tour')).toBeTruthy();
    expect(button('Back')).toBeUndefined();
  });

  it('Next and Back move between steps, and the last step offers Done', () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    const onEnd = start();
    fireEvent.click(button('Next'));
    expect(title()).toBe('Second stop');
    expect(popover().querySelector('.tour-popover__count').textContent).toBe('2 of 3');
    fireEvent.click(button('Back'));
    expect(title()).toBe('First stop');
    fireEvent.click(button('Next'));
    fireEvent.click(button('Next'));
    expect(button('Next')).toBeUndefined();
    fireEvent.click(button('Done'));
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('Skip tour ends it', () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    const onEnd = start();
    fireEvent.click(button('Skip tour'));
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('Escape ends it', () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    const onEnd = start();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('leaves Escape to a modal that is open over the tour', () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    const onEnd = start();
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    const field = document.createElement('input');
    modal.appendChild(field);
    document.body.appendChild(modal);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('skips a step whose anchor is missing and counts only the shown steps', () => {
    addAnchor('a');
    addAnchor('c');
    start();
    expect(popover().querySelector('.tour-popover__count').textContent).toBe('1 of 2');
    fireEvent.click(button('Next'));
    expect(title()).toBe('Third stop');
    expect(popover().querySelector('.tour-popover__count').textContent).toBe('2 of 2');
  });

  it('skips a step whose element disappears during the tour', () => {
    addAnchor('a');
    const b = addAnchor('b');
    addAnchor('c');
    start();
    b.remove();
    fireEvent.click(button('Next'));
    expect(title()).toBe('Third stop');
    fireEvent.click(button('Back'));
    expect(title()).toBe('First stop');
  });

  it('ends at once when no anchor is on screen', () => {
    const onEnd = start();
    expect(popover()).toBeNull();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('places the popover again once the layout settles', async () => {
    const a = addAnchor('a', { left: 20, top: 20, width: 100, height: 40 });
    addAnchor('b');
    addAnchor('c');
    start();
    const before = popover().getAttribute('style');
    a.getBoundingClientRect = () => /** @type {any} */ ({
      left: 20, top: 120, width: 100, height: 40, right: 120, bottom: 160,
    });
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
    expect(popover().getAttribute('style')).not.toBe(before);
  });

  it('marks the current anchor and clears the mark when the step changes', () => {
    const a = addAnchor('a');
    const b = addAnchor('b');
    addAnchor('c');
    start();
    expect(a.hasAttribute('data-tour-active')).toBe(true);
    fireEvent.click(button('Next'));
    expect(a.hasAttribute('data-tour-active')).toBe(false);
    expect(b.hasAttribute('data-tour-active')).toBe(true);
  });

  it('moves focus to the popover on each step', () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    start();
    expect(document.activeElement).toBe(popover());
    fireEvent.click(button('Next'));
    expect(document.activeElement).toBe(popover());
  });

  it('is a non-modal dialog named by its title and described by its body', () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    start();
    expect(popover().getAttribute('role')).toBe('dialog');
    expect(popover().getAttribute('aria-modal')).toBe('false');
    expect(document.getElementById(popover().getAttribute('aria-labelledby')).textContent).toBe('First stop');
    expect(document.getElementById(popover().getAttribute('aria-describedby')).textContent)
      .toBe('About the first thing.');
  });

  it('lets the reader use the page: focus outside the popover stays there', async () => {
    ['a', 'b', 'c'].forEach((id) => addAnchor(id));
    const input = document.createElement('input');
    document.body.appendChild(input);
    start();
    input.focus();
    await new Promise((r) => setTimeout(r, 10));
    expect(document.activeElement).toBe(input);
    expect(popover()).not.toBeNull();
  });

  it.each([
    ['Done', () => { fireEvent.click(button('Next')); fireEvent.click(button('Next')); fireEvent.click(button('Done')); }],
    ['Skip tour', () => fireEvent.click(button('Skip tour'))],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ])('ends with focus on the last step\'s element (%s)', (_how, end) => {
    ['a', 'b', 'c'].forEach((id) => { addAnchor(id).setAttribute('tabindex', '-1'); });
    const onEnd = start();
    end();
    expect(onEnd).toHaveBeenCalledOnce();
    const lastId = _how === 'Done' ? 'c' : 'a';
    expect(document.activeElement).toBe(document.querySelector(`[data-tour="${lastId}"]`));
  });

  it('removes the mark when the tour unmounts', () => {
    const a = addAnchor('a');
    addAnchor('b');
    addAnchor('c');
    start();
    act(() => { cleanup(); });
    expect(a.hasAttribute('data-tour-active')).toBe(false);
  });
});

describe('Tour with prepare', () => {
  const frame = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
  const hidden = { left: 0, top: 0, width: 0, height: 0 };

  it('counts a step whose element is off screen, and brings it on screen before pointing at it', async () => {
    addAnchor('a');
    const b = addAnchor('b', hidden);
    const shown = { left: 20, top: 200, width: 100, height: 40, right: 120, bottom: 240 };
    const prepare = vi.fn((step) => { if (step.anchor === 'b') b.getBoundingClientRect = () => /** @type {any} */ (shown); });
    render(h(Tour, { steps: STEPS, prepare, onEnd: vi.fn() }));
    await frame();
    expect(popover().querySelector('.tour-popover__count').textContent).toBe('1 of 2');
    fireEvent.click(button('Next'));
    await frame();
    expect(title()).toBe('Second stop');
    expect(b.hasAttribute('data-tour-active')).toBe(true);
    expect(prepare.mock.calls.map(([s]) => s.anchor)).toEqual(['a', 'b']);
  });

  it('passes over a step that stays off screen', async () => {
    addAnchor('a');
    addAnchor('b', hidden);
    addAnchor('c');
    render(h(Tour, { steps: STEPS, prepare: () => {}, onEnd: vi.fn() }));
    await frame();
    fireEvent.click(button('Next'));
    await frame();
    await frame();
    expect(title()).toBe('Third stop');
  });
});

describe('tour styles', () => {
  it('animate only when the reader has not asked for reduced motion', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/themes/tour.css', 'utf8');
    const motion = css.match(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/)?.[0] ?? '';
    const rest = css.replace(motion, '');
    expect(motion).toMatch(/transition/);
    expect(rest).not.toMatch(/transition|animation/);
  });
});
