/**
 * Per-turn action-economy toggles. The ruleset declares which action
 * slots exist (Action / Bonus Action / Reaction in 5e); this module
 * resets them for the incoming combatant and lets users tick them off.
 */

import { DEFAULT_ACTION_ECONOMY } from '../../utils/constants.js';
import { usesLeft, usesLeftKey } from '../../state/action-uses.js';
import { draftInitiative, saveInitiative } from './persistence.js';

function economySlots(ui) {
  return ui.state.settings?.systemConfig?.action_economy ?? DEFAULT_ACTION_ECONOMY;
}

/**
 * Wipe the action-use flags on an initiative entry so the incoming
 * combatant starts their turn with a fresh economy.
 */
export function resetCombatantActions(ui, entry) {
  for (const { key } of economySlots(ui)) {
    entry[key] = false;
    delete entry[usesLeftKey(key)];
  }
  entry.movement_used = 0;
}

/**
 * Flip the named action-use flag on the current combatant. Only the
 * active player (or GM) may toggle - other clients are observers.
 */
export async function toggleCombatAction(ui, type) {
  if (!ui._isMyCombatTurn() && !ui.state.isGM()) return;
  const next = draftInitiative(ui);
  const entry = next.order[next.current_index];
  if (!entry) return;
  entry[type] = !entry[type];
  delete entry[usesLeftKey(type)];
  await saveInitiative(ui, next);
}

/**
 * Spend an action. The owner of the token may do this off turn, for a reaction.
 * `uses` is how often one action may be used this way, such as two attacks.
 */
export async function markCombatActionUsed(ui, tokenId, type, uses = 1) {
  // A flag outside the economy is not an allowed write for a player, so it is never set.
  if (!economySlots(ui).some((slot) => slot.key === type)) return;
  const me = ui.state.widgetManager?.userId;
  const owns = !!me && ui.state.tokens?.get(tokenId)?.owner_user_id === me;
  if (!owns && !ui._isMyCombatTurn() && !ui.state.isGM()) return;
  const next = draftInitiative(ui);
  const entry = next.order.find((e) => e.token_id === tokenId);
  if (!entry) return;
  const left = usesLeft(entry, type);
  if (entry[type] && !(uses > 1 && left > 0)) return;
  if (uses > 1) entry[usesLeftKey(type)] = (entry[type] ? left : uses) - 1;
  entry[type] = true;
  await saveInitiative(ui, next);
}
