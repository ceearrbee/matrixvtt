// Leaving a room clears the map view state, so neither a GM's "View as
// player" nor a half-done grid calibration follows them into the next room.
import { describe, it, expect } from 'vitest';
import { destroyUI } from '../ui/lifecycle-init.js';
import { gridCalibrationSignal, viewAsPlayerSignal } from '../state/ui-signals.js';

const makeUi = () => ({
  state: { isGM: () => true },
  widgetManager: { userId: '@u:m', roomId: '!r:m' },
  _seenLogEventIds: new Set(),
});

describe('destroyUI and the map view', () => {
  it('turns View as player off', () => {
    viewAsPlayerSignal.value = true;
    destroyUI(makeUi());
    expect(viewAsPlayerSignal.value).toBe(false);
  });

  it('drops a calibration in progress', () => {
    gridCalibrationSignal.value = { mapId: 'm1', box: null };
    destroyUI(makeUi());
    expect(gridCalibrationSignal.value).toBeNull();
  });
});
