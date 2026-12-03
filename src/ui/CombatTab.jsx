/**
 * Active-turn panel inside the right-side tab strip.
 *
 * Shows the current combatant, the turn order (whose current row carries
 * the action economy pips), and the unified play-actions surface
 * (attacks / spells / items / common actions) rendered via the
 * `play_actions` section so the same UX appears on the character sheet too.
 */

import { h } from 'preact';
import { signal } from '@preact/signals';

import { initiativeSignal, tokensSignal } from '../state/signals.js';
import { EmptyState } from './EmptyState.jsx';
import { HelpIcon } from './HelpIcon.jsx';
import { ENTITY_TYPES, DEFAULT_ACTION_ECONOMY } from '../utils/constants.js';
import { _kindsForTest as SHEET_KINDS } from './characterSheetSections.js';
import { pairedSlotSection } from './attribute-pairing.js';
import { DynamicAttributes } from './DynamicAttributes.jsx';
import { opposedTargetFor, resolveOpposedRoll } from './combat/opposed-roll.js';
import { InitiativeEntry } from './InitiativeEntry.jsx';
import { filterVisibleOrder, getFogRevealedSet, isCombatEntryVisible } from './combat/combat-visibility.js';
import { isTokenHpVisible } from '../utils/token-visibility.js';
import { getHPPercentage } from '../utils/format.js';
import { bannerOwnsTurnControls } from './combat/your-turn.js';
import { GmBulkActions } from './combat/GmBulkActions.jsx';

const expandedCombatTokenIdSignal = signal(null);

function CurrentCard({ entry, token, round, showYourTurn, isVisible = true, showHp = true }) {
  if (!isVisible) return null;
  const hpText = showHp && entry?.hp_max != null ? `HP ${entry.hp_current ?? '?'}/${entry.hp_max}` : '';
  const acText = token?.ac != null ? `AC ${token.ac}` : '';
  return h('div', { class: 'combat-current-card-wrapper' }, [
    showYourTurn
      ? h('div', { class: 'your-turn-banner', style: 'margin-bottom:var(--space-md)' }, 'Your turn')
      : h('div', { style: 'font-size:var(--font-size-xs);color:var(--color-text-secondary);margin-bottom:var(--space-sm)' }, [
          'Current: ',
          h('strong', null, entry?.name || '-'),
        ]),
    h('div', { class: 'combat-current-card' }, [
      h('div', { class: 'combat-current-card__name' }, entry?.name || '-'),
      h('div', { class: 'combat-current-card__stats' }, [
        h('span', null, hpText),
        acText && h('span', null, acText),
        h('span', null, `Round ${round || 1}`),
      ]),
    ]),
  ]);
}

const PLAY_ACTIONS_CONFIG = {
  kind: 'play_actions',
  label: 'Actions',
  groups: [
    { label: 'Attacks', source: 'character_actions', filter: 'attack' },
    { label: 'Spells',  source: 'spell_ids' },
    { label: 'Items',   source: 'inventory_consumables' },
    { label: 'Common',  source: 'ruleset_common_actions' },
  ],
};

export function CombatTab({ ui }) {
  initiativeSignal.value; tokensSignal.value;
  const { order, current_index, active, round } = ui.state.initiative;

  const expandedTokenId = expandedCombatTokenIdSignal.value;
  const onExpand = (tokenId) => {
    expandedCombatTokenIdSignal.value = expandedCombatTokenIdSignal.value === tokenId ? null : tokenId;
  };



  const isGM = typeof ui?.state?.isGM === 'function' ? ui.state.isGM() : false;

  if (!active || !order?.length) {
    const empty = h(EmptyState, {
      title: 'Combat is not active.',
      body: 'Start an encounter to track initiative and turns.',
      cta: isGM && ui?.rollInitiative ? { label: 'Start combat', onClick: () => ui.rollInitiative() } : null,
    });
    return isGM ? h('div', { style: 'padding:var(--space-md)' }, [empty, h(GmBulkActions, { ui })]) : empty;
  }

  const myTurn = ui._isMyCombatTurn();
  const bannerOwns = bannerOwnsTurnControls(ui.state, ui.state.initiative);
  const canControl = isGM || myTurn;
  const entry = order[current_index];
  const token = entry ? ui.state.tokens.get(entry.token_id) : null;
  const fogRevealedSet = getFogRevealedSet(ui.state, isGM);
  const currentVisible = isCombatEntryVisible(ui.state, entry, isGM, fogRevealedSet);
  const currentShowHp = token ? isTokenHpVisible(ui.state, token, isGM) : isGM;
  const visibleOrder = filterVisibleOrder(ui.state, order, isGM);
  // Resolve the combatant's authored data - characters for PCs, NPC
  // records for NPCs. For NPCs we synthesize a character-shaped object
  // when only the inline token.actions are present (legacy paste-in
  // stat blocks didn't always create a backing NPC).
  const sheet = token?.sheet_id ? (ui.state.characters.get(token.sheet_id) || ui.state.npcs.get(token.sheet_id)) : null;
  const combatantCharacter = sheet ?? (token?.type === ENTITY_TYPES.NPC && token.actions
    ? { id: token.id, name: token.name, actions: token.actions }
    : null);
  const ruleset = ui.state.settings.systemConfig;
  const economy = ruleset?.action_economy ?? DEFAULT_ACTION_ECONOMY;

  const turnOrderSection = h('div', { class: 'combat-tab__order' }, [
    h('div', { class: 'combat-section' }, ['Turn order ', h(HelpIcon, { term: 'initiative' })]),
    h('div', { class: 'initiative-entries', role: 'list' },
      visibleOrder.map(({ entry: e, index }) => h(InitiativeEntry, {
        key: e.token_id,
        ui,
        entry: e,
        index,
        current_index,
        isGM,
        myTurn: myTurn && index === current_index,
        actionEconomy: economy,
        getHPPercentage,
        isExpanded: expandedTokenId === e.token_id,
        onExpand,
      }))
    ),
  ]);

  if (!canControl) {
    return h('div', {
      class: 'combat-tab-wrapper combat-tab-wrapper--view-only',
      style: 'padding:var(--space-md)',
    }, [
      h(CurrentCard, { entry, token, round, showYourTurn: myTurn && !bannerOwns, isVisible: currentVisible, showHp: currentShowHp }),
      turnOrderSection,
    ]);
  }

  const pairedSlots = pairedSlotSection(ruleset);

  return h('div', { class: 'combat-tab-wrapper', style: 'padding:var(--space-md)' }, [
    h(CurrentCard, { entry, token, round, showYourTurn: myTurn && !bannerOwns, isVisible: currentVisible, showHp: currentShowHp }),
    turnOrderSection,
    // Slot-paired systems (Risus): the named pools ARE the combat
    // actions, so the combatant's clichés render as roll buttons.
    // With an enemy token selected, the roll resolves opposed: the
    // defender answers with their best pool and the loser ticks a die.
    pairedSlots && sheet && h('div', null, [
      h('div', { class: 'combat-section' }, pairedSlots.label || 'Attributes'),
      h(DynamicAttributes, {
        ui, attributes: sheet.attributes || {}, character: sheet,
        onRoll: (label, value) => {
          const targetTokenId = opposedTargetFor(ui);
          if (!targetTokenId) return ui.rollAttributeCheck?.(label, value);
          return resolveOpposedRoll(ui, {
            attackerName: entry?.name ?? sheet.name,
            attackerLabel: label,
            attackerDice: value,
            attackerTokenId: entry?.token_id,
            targetTokenId,
          });
        },
      }),
    ]),
    combatantCharacter && SHEET_KINDS.play_actions({
      ui, character: combatantCharacter, config: PLAY_ACTIONS_CONFIG,
    }),
    h('div', { class: 'combat-tab__turn-actions', style: 'display:flex;flex-wrap:wrap;gap:var(--space-sm);margin-top:var(--space-md)' }, [
      isGM && h('button', {
        type: 'button',
        class: 'dbt',
        'data-action': 'prev-turn',
        'aria-label': 'Previous turn',
        title: 'Previous turn ([)',
        onClick: () => ui.prevTurn?.(),
      }, 'Previous turn'),
      !bannerOwns && h('button', {
        type: 'button',
        class: 'btn-primary',
        style: 'flex:1',
        'data-action': 'end-turn',
        'aria-label': 'End turn',
        title: 'End turn (])',
        onClick: () => ui.nextTurn(),
      }, 'End turn'),
      isGM && h('button', {
        type: 'button',
        class: 'dbt dbt--danger',
        'data-action': 'end-combat',
        'aria-label': 'End combat',
        title: 'End combat',
        onClick: () => ui.endCombat?.(),
      }, 'End combat'),
    ]),
    isGM && h(GmBulkActions, { ui }),
  ]);
}
