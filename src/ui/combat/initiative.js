/**
 * Initiative bookkeeping: sorting, adding/removing combatants,
 * re-ordering, and one-off entry edits. Starting combat lives in
 * `start-combat.js`; this file handles the in-combat mutations.
 */

import { INITIATIVE_MODES, STORAGE_KEYS } from '../../utils/constants.js';
import { toast } from 'sonner';
import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';
import { draftInitiative, saveInitiative } from './persistence.js';
import { resetCombatantActions } from './action-economy.js';
import { isTokenAnnounceable } from '../../state/reader.js';
import { tieBreakStat, initiativeBonus, rollInitiativeValue, buildInitiativeEntry } from './initiative-entry.js';

/**
 * Resolve the effective initiative mode for this session.
 * Priority: localStorage override → ruleset default → 'individual'.
 */
export function getInitiativeMode(ui) {
  try {
    const override = localStorage.getItem(STORAGE_KEYS.INITIATIVE_MODE_OVERRIDE);
    if (override && override !== 'auto') return override;
  } catch { /* localStorage may be blocked in widget context */ }
  return ui.state.settings?.systemConfig?.initiative?.mode || INITIATIVE_MODES.INDIVIDUAL;
}

/**
 * Sort an order array in-place by initiative (desc), breaking ties via
 * the ruleset-declared tie-break stat (also desc). No tie-break stat
 * ⇒ ties keep their insertion order.
 */
export function sortInitiativeOrder(ui, order) {
  const statKey = tieBreakStat(ui);
  if (!statKey) {
    return order.sort((a, b) => b.initiative - a.initiative);
  }
  const statFor = (entry) => {
    const sheet = ui.state.characters.get(entry.character_id) || ui.state.npcs.get(entry.character_id);
    return sheet?.attributes?.[statKey] ?? 10;
  };
  return order.sort((a, b) => (b.initiative - a.initiative) || (statFor(b) - statFor(a)));
}

/**
 * Add a token to an existing order (or start combat if no order yet).
 * Re-adding the same token replaces its entry instead of duplicating.
 */
export async function addTokenToInitiative(ui, tokenId) {
  const token = ui.state.tokens.get(tokenId);
  if (!token) return;

  let roll;
  try {
    roll = rollInitiativeValue(ui, initiativeBonus(ui, token));
  } catch {
    ui._toast(`Couldn't roll initiative for ${token.name}. Check the ruleset's initiative roll.`, 'error');
    return;
  }
  const entry = buildInitiativeEntry(tokenId, token, roll);

  if (!ui.state.initiative.active) {
    try {
      await ui.state.updateInitiative({ active: true, round: 1, current_index: 0, order: [entry] });
    } catch (error) {
      showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to start combat', error));
      return;
    }
  } else {
    const next = draftInitiative(ui);
    const currentId = next.order[next.current_index]?.id;
    const idx = next.order.findIndex((e) => e.token_id === tokenId);
    if (idx !== -1) next.order[idx] = entry;
    else next.order.push(entry);
    sortInitiativeOrder(ui, next.order);
    next.current_index = Math.max(0, next.order.findIndex((e) => e.id === currentId));
    await saveInitiative(ui, next);
  }
  if (ui.chat && isTokenAnnounceable(ui.state, token)) await ui.chat.announceMessage(`${token.name} rolled ${roll} for initiative.`);
}

/**
 * GM action: remove a token from the order. Removing the current
 * combatant hands the turn to the next one with a fresh action economy.
 */
export async function removeFromInitiative(ui, tokenId) {
  if (!ui.state.isGM()) return;
  const next = draftInitiative(ui);
  const { order, current_index } = next;
  const idx = order.findIndex((e) => e.token_id === tokenId);
  if (idx === -1) return;

  const [removed] = order.splice(idx, 1);
  const offerUndo = () => toast(`${removed.name} removed from initiative.`, {
    action: { label: 'Undo', onClick: () => restoreToInitiative(ui, removed, idx, idx < current_index) },
  });

  if (order.length === 0) {
    try {
      await ui.state.clearInitiative();
    } catch (error) {
      showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to end combat', error));
      return;
    }
    offerUndo();
    return;
  }

  if (idx < current_index) {
    next.current_index = current_index - 1;
  } else if (idx === current_index) {
    const wrapped = current_index >= order.length;
    next.current_index = wrapped ? 0 : current_index;
    if (wrapped) next.round += 1;
    resetCombatantActions(ui, order[next.current_index]);
  }

  await saveInitiative(ui, next);
  offerUndo();
}

async function restoreToInitiative(ui, entry, idx, wasBeforeCurrent) {
  const init = ui.state.initiative;
  if (!init.active || init.order.length === 0) {
    await ui.state.updateInitiative({ active: true, round: init.round || 1, current_index: 0, order: [entry] });
    return;
  }
  if (init.order.some((e) => e.token_id === entry.token_id)) return;
  const next = draftInitiative(ui);
  next.order.splice(Math.min(idx, next.order.length), 0, entry);
  if (wasBeforeCurrent) next.current_index += 1;
  await saveInitiative(ui, next);
}

/**
 * Drag-and-drop reorder. Keeps `current_index` pointing at the same
 * combatant after the shuffle.
 */
export async function reorderInitiative(ui, fromIndex, toIndex) {
  const next = draftInitiative(ui);
  const currentId = next.order[next.current_index]?.id;
  const [moved] = next.order.splice(fromIndex, 1);
  next.order.splice(toIndex, 0, moved);
  next.current_index = Math.max(0, next.order.findIndex((e) => e.id === currentId));
  await saveInitiative(ui, next);
}

/**
 * GM override: type a new initiative value into an existing entry. Resorts
 * the order and keeps the current pointer on the same combatant.
 */
export async function setInitiativeRoll(ui, index, rawValue) {
  if (!ui.state.isGM()) return;
  const value = parseInt(rawValue, 10);
  if (Number.isNaN(value)) return;

  const next = draftInitiative(ui);
  const currentId = next.order[next.current_index]?.id;
  next.order[index].initiative = value;
  sortInitiativeOrder(ui, next.order);
  next.current_index = Math.max(0, next.order.findIndex((e) => e.id === currentId));

  await saveInitiative(ui, next);
}
