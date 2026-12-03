import { FOG_MODES } from '../../utils/ui-constants.js';

export function getFogRevealedSet(state, isGM) {
  if (isGM) return null;
  const fog = state?.fog ?? { mode: null, revealed: [] };
  return fog.mode === FOG_MODES.HIDDEN ? new Set(fog.revealed || []) : null;
}

function isCombatTokenVisible(state, token, isGM, fogRevealedSet = null) {
  if (isGM || !token) return true;
  if (typeof state?.isTokenVisibleToPlayer === 'function') {
    return state.isTokenVisibleToPlayer(token, fogRevealedSet);
  }
  return token.visible !== false;
}

export function isCombatEntryVisible(state, entry, isGM, fogRevealedSet = null) {
  if (isGM) return true;
  if (!entry?.token_id) return true;
  const token = state?.tokens?.get?.(entry.token_id);
  if (!token) {
    if (state?.yjs?.tokensMap?.has?.(entry.token_id)) return false;
    if (state?.tokens && state.tokens.size > 0) return false;
    return true;
  }
  return isCombatTokenVisible(state, token, isGM, fogRevealedSet);
}

export function filterVisibleOrder(state, order, isGM) {
  const fogRevealedSet = getFogRevealedSet(state, isGM);
  return (order || [])
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => isCombatEntryVisible(state, entry, isGM, fogRevealedSet));
}
