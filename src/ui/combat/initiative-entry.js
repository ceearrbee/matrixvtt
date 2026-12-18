export function tieBreakStat(ui) {
  return ui.state.settings?.systemConfig?.initiative?.tie_break_stat || null;
}

export function sheetFor(ui, token) {
  if (!token?.sheet_id) return null;
  return ui.state.characters.get(token.sheet_id) || ui.state.npcs.get(token.sheet_id);
}

export function initiativeBonus(ui, token) {
  return sheetFor(ui, token)?.initiative_bonus || 0;
}

/** Is the entry waiting for a roll this viewer may make: any for the GM, only their own tokens for a player. */
export function canRollInitiative(entry, token, isGM, userId) {
  const mine = !!token?.owner_user_id && token.owner_user_id === userId;
  return entry.initiative == null && (isGM || mine);
}

export function rollInitiativeValue(ui, bonus) {
  const template = ui._getRollFormula('initiative');
  return ui.diceRoller.roll(ui._expandFormula(template, { bonus, mod: bonus, score: bonus })).result;
}

export function buildInitiativeEntry(tokenId, token, initiative) {
  return {
    id: `init_${tokenId}_${Date.now()}`,
    character_id: token.sheet_id || tokenId,
    initiative,
    token_id: tokenId,
    name: token.name,
    hp_current: token.hp_current,
    hp_max: token.hp_max,
  };
}

export function tokensOnActiveMap(ui) {
  const activeId = ui.state.roomMapId;
  return [...ui.state.tokens].filter(([, token]) => token.map_id === activeId);
}
