/**
 * Which first-arrival surface owns the slot above the map.
 *
 * A new arrival can owe the user a setup invite modal, the privacy
 * notice, the recap, the Next steps row and a tour offer. Stacked, they push the
 * map down and ask four things at once, so one shows at a time, in this
 * order. The tour offer waits for the earlier ones to be dismissed or
 * finished, and takes the slot from Next steps once its first chip is
 * done, then hands it back when answered.
 */
import { signal } from '@preact/signals';

export const ARRIVAL = Object.freeze({
  INVITE: 'invite',
  PRIVACY: 'privacy',
  RECAP: 'recap',
  NEXT_STEPS: 'next-steps',
  TOUR: 'tour',
});

/** True from the end of campaign setup until the invite modal it opens closes. */
export const setupInviteOpenSignal = signal(false);

export function resetArrivalQueue() {
  setupInviteOpenSignal.value = false;
}

/**
 * @param {{ inviteOpen: boolean, privacy: boolean, recap?: boolean, nextSteps: boolean,
 *           nextStepsStarted: boolean, tour: boolean }} pending
 * @returns {string | null} an ARRIVAL value, or null when nothing is pending
 */
export function pickArrival({ inviteOpen, privacy, recap, nextSteps, nextStepsStarted, tour }) {
  if (inviteOpen) return ARRIVAL.INVITE;
  if (privacy) return ARRIVAL.PRIVACY;
  if (recap) return ARRIVAL.RECAP;
  if (tour && (!nextSteps || nextStepsStarted)) return ARRIVAL.TOUR;
  if (nextSteps) return ARRIVAL.NEXT_STEPS;
  return null;
}
