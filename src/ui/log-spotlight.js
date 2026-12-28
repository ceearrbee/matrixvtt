/**
 * Keeps `latestActionSignal` on the newest live combat result. Called from
 * `log()` for live entries only; history replay never reaches it, so a page
 * reload does not spotlight an old hit.
 */

import { ACTION_TYPES, LOG_KINDS } from '../utils/constants.js';
import { initiativeSignal } from '../state/signals.js';
import { latestActionSignal } from '../state/ui-signals.js';
import { mergeActionCards } from './log-action-cards.js';

// Each of these starts a new stretch of play, so the last result is stale.
const BOUNDARY_TYPES = new Set([
  ACTION_TYPES.TURN, ACTION_TYPES.ROUND, ACTION_TYPES.COMBAT_START, ACTION_TYPES.COMBAT_END,
]);

/**
 * @param {Array<Record<string, any>>} activityLog  newest-first, already holding `entry`
 * @param {Record<string, any>} entry  the entry just logged
 */
export function updateSpotlight(activityLog, entry) {
  const action = entry.action;
  if (BOUNDARY_TYPES.has(action?.type)) {
    latestActionSignal.value = null;
    return;
  }
  // The damage that follows an attack carries the same action_id, so the
  // card is rebuilt from every entry of that action.
  const sameAction = !action ? [] : activityLog
    .filter((e) => e.action?.action_id === action.action_id)
    .map((e) => ({ kind: 'action', entry: e }));
  const card = mergeActionCards(sameAction).find((item) => item.kind === 'card');
  if (card) latestActionSignal.value = card;
  // Without turns, the next thing said or rolled ends it.
  else if (!initiativeSignal.value?.active && (entry.kind === LOG_KINDS.CHAT || entry.kind === LOG_KINDS.DICE)) latestActionSignal.value = null;
}
