// Leaving a room tears down the tour: a running tour stops and an
// unanswered offer does not follow the reader into the next room.
import { describe, it, expect, beforeEach } from 'vitest';
import { destroyUI } from '../ui/lifecycle-init.js';
import {
  tourStepsSignal, tourOfferSignal, startTour, requestTourOffer,
} from '../ui/tour/tour-state.js';

const makeUi = () => ({
  state: { isGM: () => true },
  widgetManager: { userId: '@u:m', roomId: '!r:m' },
  _seenLogEventIds: new Set(),
});

beforeEach(() => {
  tourStepsSignal.value = null;
  tourOfferSignal.value = null;
});

describe('destroyUI and the tour', () => {
  it('stops a running tour', () => {
    startTour(false);
    destroyUI(makeUi());
    expect(tourStepsSignal.value).toBeNull();
  });

  it('forgets an unanswered offer', () => {
    requestTourOffer('!r:m');
    destroyUI(makeUi());
    expect(tourOfferSignal.value).toBeNull();
  });
});
