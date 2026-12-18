// The tour is offered once per user, GM or player, the first time they are
// in a room that has a campaign. Either answer is remembered per user.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { TourOffer } from '../ui/tour/TourOffer.jsx';
import { tourRunningSignal, startTour, endTour } from '../ui/tour/tour-state.js';
import { STORAGE_KEYS } from '../utils/constants.js';

function makeUi({ isGM = false, userId = '@u:hs', roomId = '!r:hs', campaign = true } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      yjs: { settingsMap: { size: campaign ? 3 : 0 } },
    },
    widgetManager: { userId, roomId },
  });
}

const flagKey = (userId = '@u:hs') => `${STORAGE_KEYS.TOUR_SEEN}::${userId}`;
const offer = (container) => container.querySelector('.tour-offer');
const button = (container, label) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent === label);

beforeEach(() => {
  localStorage.clear();
  endTour();
  document.body.innerHTML = '';
});
afterEach(() => cleanup());

describe('the tour offer', () => {
  it.each([[true], [false]])('asks anyone in a room with a campaign (GM: %s)', (isGM) => {
    const { container } = render(h(TourOffer, { ui: makeUi({ isGM }) }));
    expect(offer(container).textContent).toContain('Take a short tour?');
    expect(button(container, 'Start tour')).toBeTruthy();
    expect(button(container, 'Not now')).toBeTruthy();
  });

  it.each([[true], [false]])('asks nobody in a plain chat room (GM: %s)', (isGM) => {
    const { container } = render(h(TourOffer, { ui: makeUi({ isGM, campaign: false }) }));
    expect(offer(container)).toBeNull();
  });

  it('Start tour starts the tour, remembers the answer and hides the offer', () => {
    const { container } = render(h(TourOffer, { ui: makeUi() }));
    fireEvent.click(button(container, 'Start tour'));
    expect(tourRunningSignal.value).toBe(true);
    expect(localStorage.getItem(flagKey())).toBe('1');
    expect(offer(container)).toBeNull();
  });

  it('Not now remembers the answer without starting the tour', () => {
    const { container } = render(h(TourOffer, { ui: makeUi() }));
    fireEvent.click(button(container, 'Not now'));
    expect(tourRunningSignal.value).toBe(false);
    expect(localStorage.getItem(flagKey())).toBe('1');
    expect(offer(container)).toBeNull();
  });

  it('Not now puts focus on the main region instead of dropping it', () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    document.body.appendChild(main);
    const { container } = render(h(TourOffer, { ui: makeUi() }), { container: document.body.appendChild(document.createElement('div')) });
    fireEvent.click(button(container, 'Not now'));
    expect(document.activeElement).toBe(main);
  });

  it('stays gone after a remount', () => {
    const first = render(h(TourOffer, { ui: makeUi() }));
    fireEvent.click(button(first.container, 'Not now'));
    cleanup();
    const { container } = render(h(TourOffer, { ui: makeUi() }));
    expect(offer(container)).toBeNull();
  });

  it('keeps the answer per user', () => {
    localStorage.setItem(flagKey('@a:hs'), '1');
    const gone = render(h(TourOffer, { ui: makeUi({ userId: '@a:hs' }) }));
    expect(offer(gone.container)).toBeNull();
    cleanup();
    const shown = render(h(TourOffer, { ui: makeUi({ userId: '@b:hs' }) }));
    expect(offer(shown.container)).toBeTruthy();
  });

  it('counts a tour started from the menu as an answer', () => {
    const { container } = render(h(TourOffer, { ui: makeUi() }));
    act(() => { startTour(); });
    expect(offer(container)).toBeNull();
    act(() => { endTour(); });
    expect(offer(container)).toBeNull();
    expect(localStorage.getItem(flagKey())).toBe('1');
  });
});
