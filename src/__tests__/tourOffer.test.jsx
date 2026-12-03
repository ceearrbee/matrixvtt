// The tour is offered once per user: to a GM when campaign setup ends,
// and to a player the first time they are in a room that has a campaign.
// Either answer is remembered per user.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { TourOffer } from '../ui/tour/TourOffer.jsx';
import {
  tourStepsSignal, tourOfferSignal, requestTourOffer, startTour, endTour,
} from '../ui/tour/tour-state.js';
import { GM_TOUR, PLAYER_TOUR } from '../ui/tour/tour-steps.js';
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
  tourStepsSignal.value = null;
  tourOfferSignal.value = null;
  document.body.innerHTML = '';
});
afterEach(() => cleanup());

describe('the tour offer', () => {
  it('asks a player in a room with a campaign', () => {
    const { container } = render(h(TourOffer, { ui: makeUi() }));
    expect(offer(container).textContent).toContain('Take a short tour?');
    expect(button(container, 'Start tour')).toBeTruthy();
    expect(button(container, 'Not now')).toBeTruthy();
  });

  it('does not ask a player in a plain chat room', () => {
    const { container } = render(h(TourOffer, { ui: makeUi({ campaign: false }) }));
    expect(offer(container)).toBeNull();
  });

  it('asks a GM only once setup has finished', () => {
    const ui = makeUi({ isGM: true });
    const { container } = render(h(TourOffer, { ui }));
    expect(offer(container)).toBeNull();
    act(() => { requestTourOffer('!r:hs'); });
    expect(offer(container)).toBeTruthy();
  });

  it('does not carry a GM offer into another room', () => {
    act(() => { requestTourOffer('!old:hs'); });
    const { container } = render(h(TourOffer, { ui: makeUi({ isGM: true, roomId: '!new:hs' }) }));
    expect(offer(container)).toBeNull();
  });

  it('Start tour starts the tour for the role, remembers the answer and hides the offer', () => {
    const { container } = render(h(TourOffer, { ui: makeUi() }));
    fireEvent.click(button(container, 'Start tour'));
    expect(tourStepsSignal.value).toBe(PLAYER_TOUR);
    expect(localStorage.getItem(flagKey())).toBe('1');
    expect(offer(container)).toBeNull();
  });

  it('starts the GM tour for a GM', () => {
    const { container } = render(h(TourOffer, { ui: makeUi({ isGM: true }) }));
    act(() => { requestTourOffer('!r:hs'); });
    fireEvent.click(button(container, 'Start tour'));
    expect(tourStepsSignal.value).toBe(GM_TOUR);
  });

  it('Not now remembers the answer without starting the tour', () => {
    const { container } = render(h(TourOffer, { ui: makeUi() }));
    fireEvent.click(button(container, 'Not now'));
    expect(tourStepsSignal.value).toBeNull();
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
    act(() => { startTour(false); });
    expect(offer(container)).toBeNull();
    act(() => { endTour(); });
    expect(offer(container)).toBeNull();
    expect(localStorage.getItem(flagKey())).toBe('1');
  });
});
