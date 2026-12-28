/**
 * A `vtt_action` is a claim by the sender. The log cards, token history and
 * map floats act on it only when the sender could have caused the result:
 * the GM, or the owner of the token or character the action names.
 */

import { ACTION_TYPES } from '../utils/constants.js';
import { userOwnsCharacter, userOwnsToken, isGmLevel } from '../state/reader.js';

// A player's payload cannot vouch for a token's hit points: damage on a
// monster they do not own would show whatever `hp` they typed.
function withoutHp(action) {
  if (!action?.hp) return action;
  const { hp: _hp, ...rest } = action;
  return rest;
}

/**
 * The action when `sender` may have produced it, else null so the message
 * renders as plain chat. Only the GM's `hp` is kept.
 * @param {any} state  the StateManager
 * @param {string | null | undefined} sender  Matrix user id of the event sender
 * @param {Record<string, any> | null} action  validated payload
 */
export function trustVttAction(state, sender, action) {
  if (!action || !sender) return null;
  if (isGmLevel(state?.powerLevels, sender)) return action;
  return withoutHp(trustPlayerAction(state, sender, action));
}

function trustPlayerAction(state, sender, action) {
  const actor = action.actor_token_id;
  const target = action.target_token_id;
  const owns = (tokenId) => userOwnsToken(state, sender, tokenId);

  switch (action.type) {
    case ACTION_TYPES.ATTACK:
      return actor && owns(actor) ? action : null;
    case ACTION_TYPES.DAMAGE:
    case ACTION_TYPES.HEAL:
      return (actor && owns(actor)) || (!actor && target && owns(target)) ? action : null;
    case ACTION_TYPES.ROLL:
      if (action.character_id && !userOwnsCharacter(state, sender, action.character_id)) return null;
      return !actor || owns(actor) ? action : null;
    case ACTION_TYPES.RESUME:
    case ACTION_TYPES.REQUEST:
      return null;
    default:
      // Turn and combat announcements name only the turn token.
      return actor || target ? null : action;
  }
}
