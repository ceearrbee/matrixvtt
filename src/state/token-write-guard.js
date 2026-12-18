/**
 * What a player (not a GM) may write to a token. Moving waits for the
 * owner's turn. Conditions, and taking or releasing the token, do not.
 */

import { canMoveToken, sameValue, userOwnsToken } from './reader.js';
import { getConditions } from './rulesets.js';

function changedKeys(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !sameValue(before[key], after[key]));
}

function conditionKeys(sm) {
  const levels = getConditions(sm.settings?.systemConfig).map((c) => c.level_field).filter(Boolean);
  return new Set(['conditions', 'condition_durations', ...levels]);
}

/**
 * The owner changes only `owner_user_id`: to themselves when they hold the
 * token's sheet, or to nobody when letting go.
 */
function isOwnershipWrite(sm, userId, tokenId, existing, next) {
  if (changedKeys(existing, next).some((key) => key !== 'owner_user_id')) return false;
  if (next.owner_user_id === userId) return userOwnsToken(sm, userId, tokenId);
  return next.owner_user_id === null && existing.owner_user_id === userId;
}

export function playerMayWriteToken(sm, userId, tokenId, next) {
  const existing = sm.tokens?.get?.(tokenId);
  if (!existing) return false;
  if (next.controlled_by !== undefined && next.controlled_by !== existing.controlled_by) return false;
  if (next.owner_user_id !== undefined && next.owner_user_id !== existing.owner_user_id) {
    return isOwnershipWrite(sm, userId, tokenId, existing, next);
  }
  if (canMoveToken(sm, tokenId)) return true;
  if (existing.owner_user_id !== userId) return false;
  const allowed = conditionKeys(sm);
  return changedKeys(existing, next).every((key) => allowed.has(key));
}
