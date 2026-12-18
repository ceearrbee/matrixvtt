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
import { isTokenAnnounceable } from '../../state/reader.js';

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

  const expired = await tickOutgoingConditions(ui, order[current_index]);

  const incoming = order[newIndex];
  resetCombatantActions(ui, incoming);
  next.current_index = newIndex;
  next.round = newRound;
  // Only the last advance is kept, for Previous turn to undo.
  if (expired) next.expired_conditions = expired;
  else delete next.expired_conditions;

  const saved = await saveInitiative(ui, next);
  const incomingToken = ui.state.tokens?.get?.(incoming?.token_id);
  if (saved && ui.chat && getCombatSettings().auto_announce_round && isTokenAnnounceable(ui.state, incomingToken)) {
    await ui.chat.announceTurn(newRound, incoming.name, incoming.token_id);
  }
}

/** Ticks the outgoing token. Returns the conditions that expired, with their durations, or null. */
async function tickOutgoingConditions(ui, outgoing) {
  if (!outgoing) return null;
  const token = ui.state.tokens.get(outgoing.token_id);
  if (!token) return null;
  const { token: ticked, expired, changed } = tickConditionDurations(token);
  if (!changed) return null;
  await ui.state.updateToken(outgoing.token_id, ticked).catch(showErrorNotification);
  if (!expired.length) return null;
  const conditions = Object.fromEntries(expired.map((key) => [key, token.condition_durations[key]]));
  return { token_id: outgoing.token_id, conditions };
}

/** Gives back what the last advance expired, when it expired on the combatant we return to. */
async function restoreExpiredConditions(ui, incoming, record) {
  if (!record || record.token_id !== incoming?.token_id) return;
  const token = ui.state.tokens.get(incoming.token_id);
  if (!token) return;
  const held = token.conditions || [];
  const back = Object.keys(record.conditions).filter((key) => !held.includes(key));
  await ui.state.updateToken(incoming.token_id, {
    ...token,
    conditions: [...held, ...back],
    condition_durations: { ...token.condition_durations, ...record.conditions },
  }).catch(showErrorNotification);
}

/**
 * Step backward one slot. GM only - undoing a turn mid-combat is a GM-
 * level correction, never a player action. Conditions that expired when
 * that turn ended come back.
 */
export async function prevTurn(ui) {
  if (!ui.state.isGM()) return;
  const next = draftInitiative(ui);
  const { order, current_index, round } = next;
  if (!order.length) return;

  const newIndex = (current_index - 1 + order.length) % order.length;
  next.current_index = newIndex;
  next.round = Math.max(1, round - (current_index === 0 ? 1 : 0));

  const record = next.expired_conditions;
  delete next.expired_conditions;
  await restoreExpiredConditions(ui, order[newIndex], record);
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
  if (saved && ui.chat && getCombatSettings().auto_announce_round && isTokenAnnounceable(ui.state, targetToken)) {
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
