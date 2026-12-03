import { viewAsPlayerSignal } from '../state/ui-signals.js';

/**
 * True when this client draws the map with GM-only content showing: a
 * GM who has not switched to the player view. A player never gets it.
 */
export function drawsGmView(mr) {
  return !!mr.state?.isGM?.() && !viewAsPlayerSignal.value;
}

/**
 * For hit tests: a predicate for tokens the GM has hidden from players,
 * while the GM looks as a player, so they cannot be clicked. Null
 * otherwise, including for a real player.
 */
export function playerViewSkip(mr) {
  if (!mr.state?.isGM?.() || !viewAsPlayerSignal.value) return null;
  return (token) => token.visible === false || token.layer === 'gm';
}
