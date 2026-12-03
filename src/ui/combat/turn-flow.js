/**
 * Turn navigation: advance to the next combatant, step backward, jump
 * to a specific slot, end combat, and query whether this client owns
 * the current turn.
 */

import { confirm } from '../confirm-dialogs.jsx';
import { tickConditionDurations } from '../../map/actions/combat.js';
import { getCombatSettings } from '../../utils/combat-settings.js';
import { resetCombatantActions } from './action-economy.js';
import { draftInitiative, saveInitiative } from './persistence.js';
import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';
import { ACTION_TYPES } from '../../utils/constants.js';

/**
 * Advance to the next combatant. Ticks durational conditions on the
 * outgoing token; announces the incoming name when chat is wired.
 */
export async function nextTurn(ui) {
  if (!ui.state.isGM() && !ui._isMyCombatTurn()) return;
  const next = draftInitiative(ui);
  const { order, current_index, round } = next;
  if (!order.length) return ui._toast('No initiative order', 'info');

  const newIndex = (current_index + 1) % order.length;
  const newRound = round + (newIndex === 0 ? 1 : 0);

  await tickOutgoingConditions(ui, order[current_index]);

  const incoming = order[newIndex];
  resetCombatantActions(ui, incoming);
  next.current_index = newIndex;
  next.round = newRound;

  const saved = await saveInitiative(ui, next);
  const incomingToken = ui.state.tokens?.get?.(incoming?.token_id);
  if (saved && ui.chat && getCombatSettings().auto_announce_round && incomingToken?.visible !== false) {
    await ui.chat.announceTurn(newRound, incoming.name, incoming.token_id);
  }
}

async function tickOutgoingConditions(ui, outgoing) {
  if (!outgoing) return;
  const token = ui.state.tokens.get(outgoing.token_id);
  if (!token) return;
  const { token: ticked, changed } = tickConditionDurations(token);
  if (!changed) return;
  await ui.state.updateToken(outgoing.token_id, ticked).catch(showErrorNotification);
}

/**
 * Step backward one slot. GM only - undoing a turn mid-combat is a GM-
 * level correction, never a player action.
 */
export async function prevTurn(ui) {
  if (!ui.state.isGM()) return;
  const next = draftInitiative(ui);
  const { order, current_index, round } = next;
  if (!order.length) return;

  const newIndex = (current_index - 1 + order.length) % order.length;
  next.current_index = newIndex;
  next.round = Math.max(1, round - (current_index === 0 ? 1 : 0));
  resetCombatantActions(ui, order[newIndex]);

  await saveInitiative(ui, next);
}

/**
 * Jump to an arbitrary slot. Announces the jump when auto-announce is on.
 */
export async function setTurn(ui, index) {
  if (!ui.state.isGM()) return;
  const next = draftInitiative(ui);
  const { order, round } = next;
  if (index < 0 || index >= order.length) return;

  next.current_index = index;
  resetCombatantActions(ui, order[index]);

  const saved = await saveInitiative(ui, next);
  const targetToken = ui.state.tokens?.get?.(order[index]?.token_id);
  if (saved && ui.chat && getCombatSettings().auto_announce_round && targetToken?.visible !== false) {
    await ui.chat.announceTurn(round, order[index].name, order[index].token_id);
  }
}

/**
 * GM action: confirm-then-clear the initiative order. Announces in
 * chat so players know combat has ended.
 */
export function endCombat(ui) {
  confirm('End combat and clear initiative?', async () => {
    try {
      await ui.state.clearInitiative();
    } catch (error) {
      showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to save initiative', error));
    }
    if (ui.chat) await ui.chat.announceCombat('Combat ended.', ACTION_TYPES.COMBAT_END);
  }, { title: 'End combat', confirmText: 'End combat', confirmClass: 'dbt--danger' });
}

/**
 * Does the current turn belong to a token this user owns? Drives UI
 * affordances (the 'your turn' banner, per-player roll buttons).
 */
export function isMyCombatTurn(ui) {
  const { active, order, current_index } = ui.state.initiative;
  if (!active || !order?.length) return false;
  const token = ui.state.tokens.get(order[current_index]?.token_id);
  return token?.owner_user_id === ui.state.widgetManager?.userId;
}
