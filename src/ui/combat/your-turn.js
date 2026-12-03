/**
 * Pure helpers for the your-turn banner. Ownership is the rule
 * canMoveToken and canWriteInitiative apply: `owner_user_id` equals the
 * viewer's user id.
 */

import { isMobileViewport } from '../useIsMobile.js';
import { currentTurnTokenId } from '../../state/reader.js';

/**
 * Ids of the tokens a user owns.
 * @param {Iterable<[string, any]>} tokens  id -> token entries
 * @param {string | null | undefined} userId
 * @returns {Set<string>}
 */
export function ownedTokenIds(tokens, userId) {
  const ids = new Set();
  if (!userId) return ids;
  for (const [id, token] of tokens) {
    if (token?.owner_user_id === userId) ids.add(id);
  }
  return ids;
}

/**
 * Is the current combatant a token this viewer owns?
 * @param {{ active?: boolean, order?: any[], current_index?: number } | undefined} initiative
 * @param {Set<string> | string[] | undefined} ownedIds
 */
export function isViewersTurn(initiative, ownedIds) {
  const current = currentTurnTokenId(initiative);
  if (!current || !ownedIds) return false;
  const owned = ownedIds instanceof Set ? ownedIds : new Set(ownedIds);
  return owned.has(current);
}

/**
 * Does the banner show for this viewer? The GM never gets it: the GM owns
 * unclaimed player tokens, so ownership says nothing about whose turn the
 * GM is waiting on.
 * @param {any} state  the StateManager (isGM, tokens, widgetManager)
 * @param {{ active?: boolean, order?: any[], current_index?: number } | undefined} initiative
 */
export function showsYourTurnBanner(state, initiative) {
  if (!initiative?.active || state?.isGM?.()) return false;
  const owned = ownedTokenIds(state?.tokens ?? [], state?.widgetManager?.userId);
  return isViewersTurn(initiative, owned);
}

/**
 * Is the banner the viewer's only End turn control and "Your turn" label?
 * A phone shows it in the map pane alone, a pane with no other turn
 * control, so the chat and panel panes keep theirs.
 * @param {any} state
 * @param {{ active?: boolean, order?: any[], current_index?: number } | undefined} initiative
 */
export function bannerOwnsTurnControls(state, initiative) {
  return !isMobileViewport() && showsYourTurnBanner(state, initiative);
}
