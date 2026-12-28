/**
 * Character claim / unclaim and the token ownership
 * sync that keeps placed tokens' `owner_user_id` pointed at whoever
 * currently holds the sheet.
 */

import { h } from 'preact';
import { confirm } from '../confirm-dialogs.jsx';
import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';
import { ENTITY_TYPES } from '../../utils/constants.js';

export const isUnowned = (character) => !character.claimed_by_user_id && !character.player_user_id;

export async function claimCharacter(ui, charId) {
  const character = ui.state.characters.get(charId);
  if (!character || !isUnowned(character)) return;

  confirm(h('span', null, ['Claim ', h('strong', null, character.name), ' as your character?']), async () => {
    // Someone may have claimed it while the dialog was open.
    const current = ui.state.characters.get(charId);
    if (!current || !isUnowned(current)) {
      ui._toast(`${character.name} was just taken by someone else.`, 'warn');
      return;
    }
    const updated = { ...current, claimed_by_user_id: ui.widgetManager.userId };
    ui.state.selectedCharacterId = charId;

    try {
      await ui.state.updateCharacter(charId, updated);
      await _syncTokenOwnership(ui, charId, ui.widgetManager.userId);
      ui._syncDisplayName();
    } catch (e) { showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to claim character', e)); }
  }, { title: 'Claim character', confirmText: 'Claim' });
}

export async function unclaimCharacter(ui, charId) {
  const character = ui.state.characters.get(charId);
  const myId = ui.widgetManager?.userId;
  const isOwner = character && myId && (character.claimed_by_user_id === myId || character.player_user_id === myId);
  if (!character || (!ui.state.isGM() && !isOwner)) return;

  const updated = { ...character, claimed_by_user_id: null, player_user_id: null };

  try {
    await ui.state.updateCharacter(charId, updated);
    await _syncTokenOwnership(ui, charId, null);
  } catch (e) { showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to release character', e)); }
}

/**
 * GM assigns ownership of a PC to a player (or clears it with a null
 * userId). Clears `claimed_by_user_id` and syncs any placed PC tokens'
 * `owner_user_id`. GM-only.
 */
export async function assignCharacterOwner(ui, charId, userId) {
  if (!ui.state.isGM()) return;
  const character = ui.state.characters.get(charId);
  if (!character) return;
  const nextOwner = userId || null;
  try {
    await ui.state.updateCharacter(charId, {
      ...character,
      player_user_id: nextOwner,
      claimed_by_user_id: null,
    });
    await _syncTokenOwnership(ui, charId, nextOwner);
  } catch (e) {
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to assign character owner', e));
  }
}

/**
 * GM assigns control of an NPC to a player (or clears it with a null
 * userId). The controlling player then sees the creature in their Party
 * roster - the model for summons, familiars, and henchmen - and owns
 * every token placed from the NPC, so they can move it. GM-only.
 */
export async function assignNPCController(ui, npcId, userId) {
  if (!ui.state.isGM()) return;
  const npc = ui.state.npcs.get(npcId);
  if (!npc) return;
  try {
    const controller = userId || null;
    await ui.state.updateNPC(npcId, { ...npc, controlled_by: controller });
    await _syncTokenOwnership(ui, npcId, controller, ENTITY_TYPES.NPC);
  } catch (e) {
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to assign NPC control', e));
  }
}

export async function releaseNPCController(ui, npcId) {
  return assignNPCController(ui, npcId, null);
}

/** @param {string} [tokenType] */
async function _syncTokenOwnership(ui, sheetId, userId, tokenType = ENTITY_TYPES.PC) {
  let failed = 0;
  for (const [tid, t] of ui.state.tokens) {
    if (t.sheet_id === sheetId && t.type === tokenType) {
      try {
        await ui.state.updateToken(tid, { ...t, owner_user_id: userId });
      } catch { failed++; }
    }
  }
  if (failed > 0) ui._toast(`Sync failed for ${failed} tokens`, 'warn');
}
