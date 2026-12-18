// Leaving a room stops a running tour.
import { describe, it, expect } from 'vitest';
import { destroyUI } from '../ui/lifecycle-init.js';
import { tourRunningSignal, startTour } from '../ui/tour/tour-state.js';

describe('destroyUI and the tour', () => {
  it('stops a running tour', () => {
    startTour();
    destroyUI({
      state: { isGM: () => true },
      widgetManager: { userId: '@u:m', roomId: '!r:m' },
      _seenLogEventIds: new Set(),
    });
    expect(tourRunningSignal.value).toBe(false);
  });
});
