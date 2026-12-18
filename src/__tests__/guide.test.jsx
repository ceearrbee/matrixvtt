/** The guide's window: finding a topic, Show me and back, and where focus goes. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act, fireEvent, waitFor } from '@testing-library/preact';

const { GuideHost } = await import('../ui/table/guide/GuideHost.jsx');
// Loaded up front, so the lazy load settles at once.
await import('../ui/table/guide/GuideBody.jsx');
const { openGuide, closeGuide, guideOpenSignal } = await import('../ui/guide-state.js');
const { tourRunningSignal, endTour } = await import('../ui/tour/tour-state.js');
const { phonePane } = await import('../ui/table/phone-panes.js');
const { resetPhonePaneSignals } = await import('../state/ui-signals/reset.js');
const { getGameSystemPresets } = await import('../state/rulesets.js');

const ui = (isGM = false) => /** @type {any} */ ({
  state: { isGM: () => isGM, settings: { system: 'dnd5e', systemConfig: getGameSystemPresets().dnd5e } },
});
const button = (name) => [...document.querySelectorAll('button')].find((b) => b.textContent === name);
const press = (name) => fireEvent.click(/** @type {Element} */ (button(name)));
const popover = () => document.querySelector('.tour-popover');

async function mount({ isGM = false, phone = false } = {}) {
  render(h(GuideHost, { ui: ui(isGM), phone }));
  act(() => { openGuide(); });
  await waitFor(() => expect(document.querySelector('.guide')).not.toBeNull());
}

function addAnchor(id) {
  const el = document.createElement('button');
  el.setAttribute('data-tour', id);
  document.body.appendChild(el);
}

beforeEach(() => {
  resetPhonePaneSignals();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(/** @type {any} */ ({
    left: 10, top: 10, width: 100, height: 40, right: 110, bottom: 50,
  }));
});
afterEach(() => {
  cleanup();
  closeGuide();
  endTour();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('guide window', () => {
  it('opens on the chapter names, then shows one topic at a time', async () => {
    await mount();
    expect(document.querySelectorAll('.guide-topic')).toHaveLength(0);
    press('Dice');
    press('Throw dice');
    press('Save a roll');
    expect(document.querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
    expect(document.querySelector('.guide-topic__body:not([hidden])')?.textContent).toContain('the star');
    press('All chapters');
    expect(button('Dice')).toBeDefined();
  });

  it('searches, and says when nothing fits', async () => {
    await mount();
    const search = /** @type {HTMLInputElement} */ (document.querySelector('input[type="search"]'));
    fireEvent.input(search, { target: { value: 'concentration' } });
    expect(button('Concentration')).toBeDefined();
    fireEvent.input(search, { target: { value: 'zebra' } });
    expect(document.querySelector('.guide')?.textContent).toContain('Nothing found');
  });

  it('Show me points at the control, and Back to guide returns to the topic with focus', async () => {
    addAnchor('dice');
    await mount();
    press('Dice');
    press('Throw dice');
    press('Show me');
    expect(document.querySelector('.guide')).toBeNull();
    await waitFor(() => expect(document.querySelector('[data-tour-active]')).not.toBeNull());
    expect(popover()?.textContent).toContain('Throw dice');
    press('Back to guide');
    expect(popover()).toBeNull();
    expect(document.activeElement?.textContent).toBe('Throw dice');
    expect(document.activeElement?.getAttribute('aria-expanded')).toBe('true');
  });

  it('says what a control waits for while it is missing', async () => {
    await mount();
    press('Fighting');
    press('Turn order');
    expect(button('Show me')).toBeUndefined();
    expect(document.querySelector('.guide-topic__waits')?.textContent).toContain('once a fight starts');
  });

  it('turns a phone to the pane of the control', async () => {
    addAnchor('story');
    await mount({ phone: true });
    press('The story');
    press('Reply and react');
    press('Show me');
    expect(phonePane()).toBe('book');
  });

  it('Escape closes it, and the tour closes it too', async () => {
    await mount();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(guideOpenSignal.value).toBe(false);
    act(() => { openGuide(); });
    press('Take the tour');
    expect(guideOpenSignal.value).toBe(false);
    expect(tourRunningSignal.value).toBe(true);
  });
});
