/**
 * Schema for the `vtt_action` payload on announcement events. It crosses a
 * trust boundary: any room member can put anything in that field.
 */

import { v } from './helpers.js';
import { ACTION_TYPES, ATTACK_OUTCOMES, VTT_ACTION_VERSION } from '../constants.js';

const id = v.pipe(v.string(), v.minLength(1), v.maxLength(120));
const round = v.pipe(v.number(), v.integer(), v.minValue(0));
const hitPoints = v.pipe(v.number(), v.finite(), v.minValue(0));

const VttActionSchema = v.object({
  v: v.literal(VTT_ACTION_VERSION),
  type: v.picklist(Object.values(ACTION_TYPES)),
  action_id: id,
  round: v.optional(round),
  turn_token_id: v.optional(id),
  actor_token_id: v.optional(id),
  target_token_id: v.optional(id),
  roll: v.optional(v.object({ total: v.pipe(v.number(), v.finite()) })),
  outcome: v.optional(v.picklist(Object.values(ATTACK_OUTCOMES))),
  delta: v.optional(v.pipe(v.number(), v.finite())),
  effect: v.optional(v.pipe(v.string(), v.maxLength(120))),
  hp: v.optional(v.object({ after: hitPoints, max: hitPoints })),
});

/**
 * The validated payload (unknown keys stripped), or null when the field is
 * missing or malformed so the message renders as plain chat.
 * @param {unknown} raw
 */
export function parseVttAction(raw) {
  const result = v.safeParse(VttActionSchema, raw);
  return result.success ? result.output : null;
}
