function isCombatTokenVisible(state, token, isGM) {
  if (isGM || !token) return true;
  if (typeof state?.isTokenVisibleToPlayer === 'function') {
    return state.isTokenVisibleToPlayer(token);
  }
  return token.visible !== false;
}

export function isCombatEntryVisible(state, entry, isGM) {
  if (isGM) return true;
  if (!entry?.token_id) return true;
  const token = state?.tokens?.get?.(entry.token_id);
  if (!token) {
    if (state?.yjs?.tokensMap?.has?.(entry.token_id)) return false;
    if (state?.tokens && state.tokens.size > 0) return false;
    return true;
  }
  return isCombatTokenVisible(state, token, isGM);
}

export function filterVisibleOrder(state, order, isGM) {
  return (order || [])
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => isCombatEntryVisible(state, entry, isGM));
}
