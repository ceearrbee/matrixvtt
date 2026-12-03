/**
 * Per-turn action-economy toggles. The ruleset declares which action
 * slots exist (Action / Bonus Action / Reaction in 5e); this module
 * resets them for the incoming combatant and lets users tick them off.
 */

import { DEFAULT_ACTION_ECONOMY } from '../../utils/constants.js';
import { draftInitiative, saveInitiative } from './persistence.js';

/**
 * Wipe the action-use flags on an initiative entry so the incoming
 * combatant starts their turn with a fresh economy.
 */
export function resetCombatantActions(ui, entry) {
  const slots = ui.state.settings.systemConfig?.action_economy ?? DEFAULT_ACTION_ECONOMY;
  for (const { key } of slots) entry[key] = false;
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
  await saveInitiative(ui, next);
}

export async function markCombatActionUsed(ui, tokenId, type) {
  if (!ui._isMyCombatTurn() && !ui.state.isGM()) return;
  const next = draftInitiative(ui);
  const entry = next.order.find((e) => e.token_id === tokenId);
  if (!entry || entry[type]) return;
  entry[type] = true;
  await saveInitiative(ui, next);
}
