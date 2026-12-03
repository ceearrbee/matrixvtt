import { EVENT_TYPES } from '../utils/constants.js';

function hpDiffers(target, hpCurrent, hpMax) {
  if (!target) return false;
  if (hpCurrent !== undefined && target.hp_current !== hpCurrent) return true;
  if (hpMax !== undefined && target.hp_max !== hpMax) return true;
  return false;
}

function withHP(obj, hpCurrent, hpMax) {
  return {
    ...obj,
    ...(hpCurrent !== undefined ? { hp_current: hpCurrent } : {}),
    ...(hpMax !== undefined ? { hp_max: hpMax } : {}),
  };
}

/**
 * Return a cloned initiative order with matching entries' HP updated,
 * plus a flag indicating whether any entry actually changed.
 */
export function syncInitiativeOrderHP(order, { tokenId = null, sheetId = null, tokens = null, hpCurrent, hpMax }) {
  if (!Array.isArray(order)) return { order, changed: false };
  let changed = false;
  const nextOrder = order.map((entry) => {
    const matchesToken = tokenId && entry.token_id === tokenId;
    const entryToken = entry.token_id ? tokens?.get?.(entry.token_id) : null;
    const matchesSheet = sheetId && (entry.character_id === sheetId || entryToken?.sheet_id === sheetId);
    if ((!matchesToken && !matchesSheet) || !hpDiffers(entry, hpCurrent, hpMax)) return entry;
    changed = true;
    return withHP(entry, hpCurrent, hpMax);
  });
  return { order: nextOrder, changed };
}

/**
 * Propagate HP changes from a character/NPC sheet to all bound tokens
 * and any matching active initiative entry.
 */
export async function syncHPFromSheet(state, sheetId, entity, { debounced = false } = {}) {
  if (!state || !sheetId || !entity) return;
  const { hp_current: hpCurrent, hp_max: hpMax } = entity;
  if (hpCurrent === undefined && hpMax === undefined) return;

  if (state.tokens) {
    for (const [tid, token] of state.tokens.entries()) {
      if (token?.sheet_id !== sheetId || !hpDiffers(token, hpCurrent, hpMax)) continue;
      const nextToken = withHP(token, hpCurrent, hpMax);
      if (debounced && typeof state.updateEntityDebounced === 'function') {
        state.tokens.set(tid, nextToken);
        state.updateEntityDebounced(EVENT_TYPES.TOKEN, tid, nextToken);
      } else if (typeof state.updateToken === 'function') {
        await state.updateToken(tid, nextToken).catch(() => {});
      }
    }
  }

  if (state.initiative?.active) {
    const { order, changed } = syncInitiativeOrderHP(state.initiative.order, {
      sheetId, tokens: state.tokens, hpCurrent, hpMax,
    });
    if (changed) {
      const nextInit = { ...state.initiative, order };
      if (debounced && typeof state.debouncedSend === 'function') {
        state.initiative = nextInit;
        state.debouncedSend(EVENT_TYPES.INITIATIVE, '', nextInit);
      } else if (typeof state.updateInitiative === 'function') {
        await state.updateInitiative(nextInit).catch(() => {});
      }
    }
  }
}

/**
 * Propagate HP changes from a token to its linked sheet (if any),
 * sibling tokens sharing that sheet, and active initiative entries.
 */
export async function syncHPFromToken(state, tokenId, token) {
  if (!state || !token) return;
  const { hp_current: hpCurrent, hp_max: hpMax, sheet_id: sheetId } = token;
  if (hpCurrent === undefined && hpMax === undefined) return;

  if (sheetId) {
    const pc = state.characters?.get?.(sheetId);
    if (pc && hpDiffers(pc, hpCurrent, hpMax) && typeof state.updateCharacter === 'function') {
      await state.updateCharacter(sheetId, withHP(pc, hpCurrent, hpMax)).catch(() => {});
    }
    const npc = state.npcs?.get?.(sheetId);
    if (npc && hpDiffers(npc, hpCurrent, hpMax) && typeof state.updateNPC === 'function') {
      await state.updateNPC(sheetId, withHP(npc, hpCurrent, hpMax)).catch(() => {});
    }
    if (state.tokens && typeof state.updateToken === 'function') {
      for (const [tid, other] of state.tokens.entries()) {
        if (tid === tokenId || other?.sheet_id !== sheetId || !hpDiffers(other, hpCurrent, hpMax)) continue;
        await state.updateToken(tid, withHP(other, hpCurrent, hpMax)).catch(() => {});
      }
    }
  }

  if (state.initiative?.active && typeof state.updateInitiative === 'function') {
    const { order, changed } = syncInitiativeOrderHP(state.initiative.order, {
      tokenId, sheetId, tokens: state.tokens, hpCurrent, hpMax,
    });
    if (changed) {
      await state.updateInitiative({ ...state.initiative, order }).catch(() => {});
    }
  }
}

/**
 * Sync linked character/NPC sheets after a bulk token HP mutation (e.g. healAll).
 */
export async function syncSheetsForTokens(state, tokensMap) {
  if (!state || !tokensMap) return;
  const seenSheets = new Set();
  for (const token of tokensMap.values()) {
    const sheetId = token?.sheet_id;
    if (!sheetId || seenSheets.has(sheetId)) continue;
    seenSheets.add(sheetId);
    const { hp_current: hpCurrent, hp_max: hpMax } = token;
    const pc = state.characters?.get?.(sheetId);
    if (pc && hpDiffers(pc, hpCurrent, hpMax) && typeof state.updateCharacter === 'function') {
      await state.updateCharacter(sheetId, withHP(pc, hpCurrent, hpMax)).catch(() => {});
    }
    const npc = state.npcs?.get?.(sheetId);
    if (npc && hpDiffers(npc, hpCurrent, hpMax) && typeof state.updateNPC === 'function') {
      await state.updateNPC(sheetId, withHP(npc, hpCurrent, hpMax)).catch(() => {});
    }
  }
}
