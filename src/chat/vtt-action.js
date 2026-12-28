/**
 * Builds the `vtt_action` payload that rides on announcement events.
 * Inbound validation lives in `src/utils/schemas/vtt-action.js`.
 */

import { VTT_ACTION_VERSION } from '../utils/constants.js';
import { currentTurnTokenId } from '../state/reader.js';
import { diceColorSignal } from '../state/ui-signals.js';
import { sendableRoll } from '../utils/schemas/vtt-action.js';

const OPTIONAL_FIELDS = [
  'round', 'turn_token_id', 'actor_token_id', 'target_token_id',
  'roll', 'outcome', 'delta', 'effect', 'hp',
  'character_ids', 'check', 'target', 'stake', 'request_id', 'character_id',
];

/**
 * Fields omitted when null or undefined. A caller passes `action_id` to tie
 * several events (an attack and its damage) to one action.
 * @param {string} type  one of ACTION_TYPES
 * @param {Record<string, any>} [fields]
 */
export function buildVttAction(type, fields = {}) {
  const action = {
    v: VTT_ACTION_VERSION,
    type,
    action_id: fields.action_id ?? crypto.randomUUID(),
  };
  for (const key of OPTIONAL_FIELDS) {
    if (fields[key] != null) action[key] = fields[key];
  }
  return action;
}

/** The `roll` field. Only a roll for everyone carries its dice, so a quiet one tells no more than its total. */
export function rollField({ total, expression, results, label, damage, visibility = 'public' }) {
  if (visibility !== 'public') return { total };
  const color = diceColorSignal.value;
  return sendableRoll({
    total,
    dice: { expression, results, ...(label && { label }), ...(color && { color }) },
    ...(damage && { damage }),
  });
}

/** The round and acting token, while combat is running. */
export function combatContext(state) {
  const init = state?.initiative;
  if (!init?.active) return {};
  const context = { round: init.round };
  const current = currentTurnTokenId(init);
  if (current) context.turn_token_id = current;
  return context;
}

/** `buildVttAction` plus the round and acting token while combat is running. */
export function buildCombatAction(state, type, fields = {}) {
  return buildVttAction(type, { ...combatContext(state), ...fields });
}

/** The payload's `hp` field, left out whenever the body text omits HP. */
export function hitPoints(showHp, after, max) {
  return showHp && after != null && max != null ? { after, max } : undefined;
}
