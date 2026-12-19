import { viewAsPlayerSignal } from '../state/ui-signals.js';
import { isOwnedByPlayer, isTokenHiddenFromPlayers, revealedSetOf } from '../state/reader.js';

/**
 * True when this client draws the map with GM-only content showing: a
 * GM who has not switched to the player view. A player never gets it.
 */
export function drawsGmView(mr) {
  return !!mr.state?.isGM?.() && !viewAsPlayerSignal.value;
}

/** Players see a pin unless the GM marked it GM-only. */
export function pinVisible(pin, gm) {
  return gm || !pin.gm_only;
}

/**
 * For hit tests: a predicate for tokens this client cannot pick. Tokens on
 * another map are out of reach for everyone. A player, and a GM looking as
 * one, also cannot pick what players cannot see. A GM looking as a player
 * keeps a player's own tokens, which that player sees from the fog.
 */
export function tokenHitSkip(mr) {
  const state = mr.state;
  const mapId = state.activeMapId;
  const isGM = !!state.isGM?.();
  if (isGM && !viewAsPlayerSignal.value) return (token) => token.map_id !== mapId;

  const revealed = revealedSetOf(state.fog);
  const hidden = isGM
    ? (token) => !isOwnedByPlayer(state, token) && isTokenHiddenFromPlayers(token, revealed)
    : (token) => state.isTokenVisibleToPlayer?.(token, revealed) === false;
  return (token) => token.map_id !== mapId || token.layer === 'gm' || hidden(token);
}
