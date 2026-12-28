/**
 * Starting combat: builds the initial initiative order and prompts the
 * GM for a resolution mode when the ruleset is in individual mode.
 *
 * Kept separate from `initiative.js` so the in-combat mutation helpers
 * (add/remove/reorder) don't share a file with the 60-line modal prompt.
 */

import { h } from 'preact';
import { Modal } from '../Modal.jsx';
import { openModal } from '../modal-host.js';
import { confirmed } from '../confirm-dialogs.jsx';
import { MODAL_WIDTHS } from '../../utils/ui-constants.js';
import { INITIATIVE_MODES, DISPOSITIONS, ACTION_TYPES } from '../../utils/constants.js';
import { getInitiativeMode, sortInitiativeOrder } from './initiative.js';
import { draftInitiative, saveInitiative } from './persistence.js';
import {
  tieBreakStat, sheetFor, initiativeBonus, rollInitiativeValue, buildInitiativeEntry, tokensOnActiveMap,
} from './initiative-entry.js';
import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';
import { isTokenAnnounceable } from '../../state/reader.js';

/** Tokens without a sheet are props, unless the map has nothing else. */
function combatants(ui) {
  const tokens = tokensOnActiveMap(ui);
  const withSheet = tokens.filter(([, token]) => sheetFor(ui, token));
  return withSheet.length ? withSheet : tokens;
}

function sideOf(token) {
  return token?.disposition || DISPOSITIONS.NEUTRAL;
}

/**
 * Individual mode: one entry per token, initiative derived from a
 * per-token callback (which may return null so the player rolls later).
 */
function buildIndividualOrder(ui, rollFn) {
  return combatants(ui).map(([tokenId, token]) => {
    const isPC = ui.state.characters.has(token.sheet_id);
    return buildInitiativeEntry(tokenId, token, rollFn({ bonus: initiativeBonus(ui, token), isPC }));
  });
}

/**
 * Side-based: one roll per disposition; all tokens on that side share
 * the roll. Tokens within a side are ordered by the ruleset tie-break.
 */
function buildSideOrder(ui, rollFor) {
  const sideRolls = {};
  const stat = tieBreakStat(ui);
  return combatants(ui).map(([tokenId, token]) => {
    const side = sideOf(token);
    if (sideRolls[side] === undefined) sideRolls[side] = rollFor(0);
    return {
      ...buildInitiativeEntry(tokenId, token, sideRolls[side]),
      side,
      _sheet_dex: sheetFor(ui, token)?.attributes?.[stat] ?? 10,
    };
  });
}

/**
 * Static mode: no roll; rank tokens by the ruleset tie-break stat.
 */
function buildStaticOrder(ui) {
  const stat = tieBreakStat(ui);
  return combatants(ui).map(([tokenId, token]) =>
    buildInitiativeEntry(tokenId, token, sheetFor(ui, token)?.attributes?.[stat] ?? 10));
}

async function commitOrder(ui, order) {
  sortInitiativeOrder(ui, order);
  try {
    await ui.state.updateInitiative({ active: true, round: 1, current_index: 0, order });
  } catch (error) {
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to save initiative', error));
  }
  if (ui.chat) {
    const isPublic = (entry) => isTokenAnnounceable(ui.state, ui.state.tokens?.get?.(entry?.token_id));
    const visibleOrder = order.filter(isPublic);
    if (visibleOrder.length > 0) {
      await ui.chat.announceInitiativeOrder(visibleOrder);
    }
    const first = order[0];
    const firstLine = first && isPublic(first)
      ? `Combat started. **Round 1.** ${first.name ?? '-'}'s turn.`
      : 'Combat started. **Round 1.**';
    await ui.chat.announceCombat(firstLine, ACTION_TYPES.COMBAT_START);
  }
}

function orderForResolutionMode(ui, resolution, rollFor) {
  if (resolution === INITIATIVE_MODES.SIDE)   return buildSideOrder(ui, rollFor);
  if (resolution === INITIATIVE_MODES.STATIC) return buildStaticOrder(ui);
  if (resolution === 'randomize')             return buildIndividualOrder(ui, ({ bonus }) => rollFor(bonus));
  if (resolution === 'players')               return buildIndividualOrder(ui, ({ bonus, isPC }) => (isPC ? null : rollFor(bonus)));
  // Fallback: manual - everyone starts at 0, GM types values in.
  return buildIndividualOrder(ui, () => 0);
}

function promptForResolutionMode(leftOut, onPick) {
  openModal((close) => {
    const pick = (mode) => { close(); onPick(mode); };
    const btn = (mode, cls, text) => h('button', { type: 'button', class: cls, onClick: () => pick(mode) }, text);
    return h(Modal, { id: 'init-mode-modal', title: 'Start combat', maxWidth: MODAL_WIDTHS.SMALL, onClose: close },
      h('div', null, [
        h('div', { style: 'margin-bottom:var(--space-2xl);' }, 'How should initiative be decided?'),
        leftOut > 0 && h('p', { class: 'form-hint' }, `${leftOut === 1 ? '1 token without a sheet stays' : `${leftOut} tokens without a sheet stay`} out. Add to Initiative in the token's More menu lets one join.`),
        h('div', { class: 'form-actions stack-md' }, [
          btn('randomize', 'dbt btn-primary', 'Randomize all'),
          btn('players', 'dbt', 'Players roll (NPCs auto-roll)'),
          btn('manual', 'dbt', 'Manual entry (all start at 0)'),
          btn('cancel', 'dbt', 'Cancel'),
        ]),
      ]));
  });
}

/**
 * GM entry point: start combat. Prompts for a resolution mode in
 * individual mode; side/static modes commit immediately.
 */
export async function rollInitiative(ui, mode) {
  if (tokensOnActiveMap(ui).length === 0) {
    // Combat runs on the room map, which is not the one a looking GM sees.
    ui._toast(ui.state.previewMapId
      ? 'Combat starts on the map your players see, and it has no tokens. Stop looking, or put this map down.'
      : 'Place tokens on the map before starting combat', 'info');
    return;
  }

  if (ui.state.initiative?.active) {
    const ok = await confirmed(
      'Combat is already active. Re-rolling initiative will reset the round counter and turn order.',
      { title: 'Restart combat?', confirmText: 'Restart combat', confirmClass: 'dbt--danger' },
    );
    if (!ok) return;
  }

  const rollFor = (bonus) => rollInitiativeValue(ui, bonus);

  const run = async (resolution) => {
    if (resolution === 'cancel') return;
    try {
      const order = orderForResolutionMode(ui, resolution, rollFor);
      await commitOrder(ui, order);
    } catch (e) {
      // The mode dialog has already closed by the time the rolls run;
      // a throw here would otherwise vanish as an unhandled rejection
      // and combat would silently fail to start.
      showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to start combat', e));
    }
  };

  if (mode) return run(mode);

  const resolveMode = getInitiativeMode(ui);
  if (resolveMode === INITIATIVE_MODES.SIDE || resolveMode === INITIATIVE_MODES.STATIC) {
    return run(resolveMode);
  }

  promptForResolutionMode(tokensOnActiveMap(ui).length - combatants(ui).length, run);
}

/**
 * Player-facing: roll initiative for a token you own. Used when combat
 * started in "players roll" mode so each player fills their own slot.
 */
export async function rollMyInitiative(ui, tokenId) {
  const { active, order } = ui.state.initiative;
  if (!active) return;
  const idx = order.findIndex((entry) => entry.token_id === tokenId);
  if (idx === -1) return;

  const token = ui.state.tokens.get(tokenId);
  if (!token) return;
  if (!ui.state.isGM() && token.owner_user_id !== ui.state.widgetManager?.userId) return;

  let roll;
  try {
    roll = rollInitiativeValue(ui, initiativeBonus(ui, token));
  } catch {
    ui._toast(`Couldn't roll initiative for ${token.name}. Check the ruleset's initiative roll.`, 'error');
    return;
  }

  const next = draftInitiative(ui);
  const currentId = next.order[next.current_index]?.id;
  next.order[idx].initiative = roll;
  sortInitiativeOrder(ui, next.order);
  next.current_index = Math.max(0, next.order.findIndex((entry) => entry.id === currentId));

  await saveInitiative(ui, next);
  if (ui.chat && isTokenAnnounceable(ui.state, token)) await ui.chat.announceMessage(`${token.name} rolled ${roll} for initiative.`);
}
