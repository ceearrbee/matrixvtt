/**
 * Session state for the tour: whether one is running. The shell picks its
 * steps. Whether the offer was ever answered lives in user-scoped storage.
 */
import { signal } from '@preact/signals';
import { roomHasCampaign } from '../next-steps.js';

export const tourRunningSignal = signal(false);

export function startTour() {
  tourRunningSignal.value = true;
}

/** Also called when the reader leaves a room. */
export function endTour() {
  tourRunningSignal.value = false;
}

/**
 * Whether this user is owed the tour offer: not answered, no tour running,
 * and in a room with a campaign. The arrival queue decides whether it shows now.
 */
export function tourOfferOwed({ ui, seen }) {
  return !seen && !tourRunningSignal.value && roomHasCampaign(ui.state);
}
