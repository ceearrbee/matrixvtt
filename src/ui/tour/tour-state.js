/**
 * Session state for the tour: which steps are running, and which room's
 * GM was just offered it after setup. Whether the offer was ever
 * answered lives in user-scoped storage, not here. Both reset when the
 * reader leaves a room.
 */
import { signal } from '@preact/signals';
import { tourStepsFor } from './tour-steps.js';
import { roomHasCampaign } from '../next-steps.js';

export const tourStepsSignal = signal(/** @type {readonly object[] | null} */ (null));
export const tourOfferSignal = signal(/** @type {{ roomId: string | null } | null} */ (null));

export function startTour(isGM) {
  tourStepsSignal.value = tourStepsFor(isGM);
}

export function endTour() {
  tourStepsSignal.value = null;
}

/** Called when campaign setup finishes, so the new GM is asked once in that room. */
export function requestTourOffer(roomId) {
  tourOfferSignal.value = { roomId: roomId ?? null };
}

/**
 * Whether this user is owed the tour offer: not answered, no tour
 * running, a GM just out of setup in this room, or a player in a room
 * with a campaign. The arrival queue decides whether it shows now.
 */
export function tourOfferOwed({ ui, seen }) {
  if (seen || tourStepsSignal.value !== null) return false;
  const offered = tourOfferSignal.value;
  const requested = offered !== null && offered.roomId === (ui.widgetManager?.roomId ?? null);
  return ui.state?.isGM?.() === true ? requested : roomHasCampaign(ui.state);
}

export function resetTour() {
  tourStepsSignal.value = null;
  tourOfferSignal.value = null;
}
