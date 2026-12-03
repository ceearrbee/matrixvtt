import { ENTITY_TYPES } from './constants.js';

/**
 * Whether a token's HP is publicly visible to non-owner players.
 * NPCs hide HP by default unless `show_hp === true`; PCs show HP unless `show_hp === false`.
 */
export function isTokenHpPublic(token) {
  if (!token) return false;
  return token.type === ENTITY_TYPES.NPC
    ? token.show_hp === true
    : token.show_hp !== false;
}

/**
 * Whether the current client (GM, token owner, or player) may see a token's HP.
 */
export function isTokenHpVisible(state, token, isGMOverride) {
  if (!token) return false;
  const isGM = isGMOverride ?? (typeof state?.isGM === 'function' ? state.isGM() : false);
  if (isGM) return true;
  const myUserId = state?.widgetManager?.userId;
  if (myUserId && token.owner_user_id === myUserId) return true;
  return isTokenHpPublic(token);
}
