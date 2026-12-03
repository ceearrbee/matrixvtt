/**
 * Single row in the initiative tracker.
 */

import { h } from 'preact';
import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { conditionAbbr, conditionLabel } from '../state/rulesets.js';
import { DISPOSITIONS } from '../utils/constants.js';
import { TOKEN_COLORS } from '../utils/ui-constants.js';
import { getHPZone } from '../utils/format.js';
import { tokensSignal, charactersSignal, npcsSignal } from '../state/signals.js';
import { keyReorderTarget } from './combat/initiative-keys.js';
import { isTokenHpVisible } from '../utils/token-visibility.js';
import { ShieldIcon, CombatIcon, DiceIcon, RunIcon, PlayIcon } from './icons/index.jsx';
import { bannerOwnsTurnControls } from './combat/your-turn.js';

function movementLabel(ui, entry, token) {
  const mvmt = ui.state.settings?.systemConfig?.movement ?? {};
  const unitsPerCell = mvmt.unitsPerCell ?? 5;
  const defaultSpeed = mvmt.defaultSpeed ?? 30;
  const sheet = ui.state.characters.get(token.sheet_id) || ui.state.npcs.get(token.sheet_id);
  const maxCells = Math.floor((sheet?.speed ?? defaultSpeed) / unitsPerCell);
  const used = entry.movement_used ?? 0;
  return { remaining: maxCells - used, max: maxCells };
}

/**
 * Render a token's per-token trackers as small badges. Standalone so
 * it can be tested without the dnd-kit context InitiativeEntry needs.
 * Returns null when there are no trackers.
 */
export function TokenTrackerBadges({ trackers, ariaContext = 'Token' }) {
  if (!Array.isArray(trackers) || trackers.length === 0) return null;
  return h('div', {
    class: 'ie__trackers',
    role: 'group',
    'aria-label': `${ariaContext} trackers`,
  }, trackers.map((t, i) => {
    const max = typeof t?.max === 'number' ? t.max : null;
    const text = max != null ? `${t.value}/${max}` : String(t.value);
    return h('span', {
      key: i,
      class: 'ie__tracker',
      title: `${t.label}: ${text}`,
      'aria-label': `${t.label}: ${text}`,
    }, [
      h('span', { class: 'ie__tracker-label' }, t.label),
      ' ',
      h('span', { class: 'ie__tracker-value' }, text),
    ]);
  }));
}

export function InitiativeEntry({
  ui, entry, index, current_index, isGM, myTurn, actionEconomy,
  getHPPercentage, isExpanded = false, onExpand = null,
}) {
  tokensSignal.value; charactersSignal.value; npcsSignal.value;
  const token = ui.state.tokens.get(entry.token_id);
  const showHp = token ? isTokenHpVisible(ui?.state, token, isGM) : isGM;
  const color = token?.color || TOKEN_COLORS.BODY_FALLBACK;
  const disposition = token?.disposition || entry.side || DISPOSITIONS.NEUTRAL;
  const DispIcon = disposition === DISPOSITIONS.FRIENDLY ? ShieldIcon : disposition === DISPOSITIONS.HOSTILE ? CombatIcon : null;
  const hpPercent = getHPPercentage(entry);
  const isCurrent = index === current_index;
  const isDefeated = (entry.hp_current ?? 1) <= 0 && (entry.hp_max ?? 0) > 0;
  const conditions = token?.conditions || [];
  const systemConfig = ui.state.settings?.systemConfig;
  const shownConds = conditions.slice(0, 5);
  const condIcons = shownConds.map((c) => conditionAbbr(systemConfig, c)).join(' ');
  const condNames = shownConds.map((c) => conditionLabel(systemConfig, c)).join(', ');
  const canControl = isCurrent && (isGM || myTurn);
  const bannerOwns = bannerOwnsTurnControls(ui.state, ui.state.initiative);
  const myUserId = ui.state.widgetManager?.userId;
  const ownsToken = token?.owner_user_id && token.owner_user_id === myUserId;
  const needsRoll = entry.initiative == null && (isGM || ownsToken);
  const move = (isCurrent && myTurn && token) ? movementLabel(ui, entry, token) : null;
  // Collapse-by-default is the standard. Inactive rows show name + init
  // + HP bar; everything else (AC, conditions, movement, HP nudgers,
  // set-turn, remove) lives behind an explicit chevron toggle. Active
  // and expanded rows show the full layout.
  const isCompact = !isCurrent && !isExpanded;

  let sortable;
  try {
    const hasDispatcher = typeof useSortable === 'function' && (
      Boolean(/** @type {any} */ (useSortable)?.mock) ||
      React?.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE?.H != null
    );
    if (hasDispatcher) {
      sortable = useSortable({ id: entry.token_id, disabled: !isGM });
    } else {
      sortable = { attributes: {}, listeners: {}, setNodeRef: null, transform: null, transition: null, isDragging: false };
    }
  } catch {
    sortable = { attributes: {}, listeners: {}, setNodeRef: null, transform: null, transition: null, isDragging: false };
  }
  const {
    attributes = {},
    listeners = {},
    setNodeRef = null,
    transform = null,
    transition = null,
    isDragging = false,
  } = sortable || {};

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(isDragging ? { opacity: 0.5, zIndex: 1, position: 'relative' } : {}),
  };

  const onEntryClick = (e) => {
    if (e.target.closest('button, input')) return;
    if (typeof ui.previewToken === 'function') ui.previewToken(entry.token_id);
    else ui._selectTokenAndSwitchTab(entry.token_id);
  };

  const onKeyDown = (e) => {
    if (!isGM) return;
    const target = keyReorderTarget(e.key, index, ui.state.initiative.order.length);
    if (target === null) return;
    e.preventDefault();
    ui.reorderInitiative(index, target);
  };

  const onInitBlur = (e) => {
    const value = e.target.value.trim();
    if (value !== '' && value !== String(entry.initiative)) ui.setInitiativeRoll(index, value);
  };
  const onInitKeyDown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') e.target.blur();
  };

  const onRemove = (e) => {
    e.stopPropagation();
    const rows = [...e.currentTarget.closest('[role="list"]').querySelectorAll('.ie')];
    const at = rows.findIndex((r) => r.contains(e.currentTarget));
    const next = rows[at + 1] ?? rows[at - 1] ?? null;
    ui.removeFromInitiative(entry.token_id);
    next?.focus();
  };

  return h('div', { style: 'display:contents' }, [
    (isCurrent && myTurn && !bannerOwns) && h('div', { class: 'your-turn-banner', 'aria-live': 'assertive' }, 'Your turn'),
    h('div', {
      class: `ie ${isCurrent ? 'cur' : ''} ${isDefeated ? 'ie--defeated' : ''}`,
      ref: setNodeRef,
      style,
      'data-token-id': entry.token_id,
      'data-index': index,
      ...attributes,
      ...listeners,
      tabIndex: 0,
      role: 'listitem',
      'aria-describedby': undefined,
      'aria-pressed': undefined,
      ...(isCurrent ? { 'aria-current': 'step' } : {}),
      'aria-label': `${entry.name}, initiative ${entry.initiative ?? '?'}${isCurrent ? ', current turn' : ''}${isDefeated ? ', defeated' : ''}.`,
      onClick: onEntryClick,
      onKeyDown,
    }, [
      h('div', { class: 'ie__header' }, [
        h('div', { class: 'ie__dot', style: `background:${color}`, 'aria-hidden': 'true' }),
        h('span', { class: `ie__name ${isCurrent ? 'ie__name--current' : ''}`, title: `Disposition: ${disposition}` }, [
          DispIcon && h(DispIcon, {}),
          DispIcon ? ' ' : '',
          entry.name,
          isDefeated && h('span', { class: 'ie__defeated-label' }, ' (defeated)'),
        ]),
        needsRoll
          ? h('button', { class: 'ie__init ie__roll-init', title: 'Roll initiative', onClick: (e) => { e.stopPropagation(); ui.rollMyInitiative(entry.token_id); } }, [h(DiceIcon, {}), ' Roll'])
          : (entry.initiative != null && Number(entry.initiative) !== 0)
            ? isGM
              ? h('input', {
                type: 'number', class: 'ie__init ie__init-input', 'data-init-roll': true, 'data-index': index,
                key: `init-${entry.initiative}`, 'aria-label': `${entry.name} initiative`, defaultValue: String(entry.initiative),
                onBlur: onInitBlur, onKeyDown: onInitKeyDown, onPointerDown: (e) => e.stopPropagation(),
              })
              : h('span', { class: 'ie__init' }, String(entry.initiative))
            : null,
      ]),
      h('div', { class: 'ie__body' }, [
        showHp && h('span', { class: 'ie__hp-text' }, `${entry.hp_current ?? '?'}/${entry.hp_max ?? '?'}`),
        showHp && h('div', {
          class: 'ie__hp-bar', role: 'meter',
          'aria-label': `${entry.name} HP`,
          'aria-valuenow': entry.hp_current ?? 0,
          'aria-valuemin': 0,
          'aria-valuemax': entry.hp_max || 1,
          style: 'flex:1',
        }, h('div', {
          class: 'ie__hp-fill',
          'data-zone': getHPZone(entry),
          style: `width:${hpPercent}%`,
        })),
        !isCompact && token?.ac != null && token.ac !== '' && h('span', { class: 'ie__ac' }, `AC ${token.ac}`),
        !isCompact && move && h('span', { class: 'ie__move', title: 'Movement remaining this turn', 'aria-label': `${move.remaining} of ${move.max} movement cells remaining` }, [h(RunIcon, {}), ` ${move.remaining}/${move.max}`]),
        !isCompact && condIcons && h('span', { class: 'ie__conditions', title: condNames }, condIcons),
        !isCompact && h(TokenTrackerBadges, { trackers: token?.trackers, ariaContext: entry.name }),
        !isCompact && isGM && h('div', { class: 'ie__hp-adjust', role: 'group', 'aria-label': `Adjust ${entry.name} HP` },
          (isCurrent ? [-5, -1, 1, 5] : [-1, 1]).map((delta) => h('button', {
            key: `hp${delta}`,
            class: 'ie__hp-adjust-btn',
            'aria-label': `${delta > 0 ? 'Heal' : 'Damage'} ${Math.abs(delta)}`,
            title: `${delta > 0 ? '+' : ''}${delta} HP`,
            onClick: (e) => { e.stopPropagation(); ui.adjustTokenHP?.(entry.token_id, delta); },
            onPointerDown: (e) => e.stopPropagation(),
          }, `${delta > 0 ? '+' : ''}${delta}`))),
        !isCompact && isGM && !isCurrent && h('button', { class: 'ie__set-turn', 'data-set-turn': true, 'data-index': index, 'aria-label': `Jump to ${entry.name}'s turn`,
        title: `Jump to ${entry.name}'s turn`, onClick: (e) => { e.stopPropagation(); ui.setTurn(index); }, onPointerDown: (e) => e.stopPropagation() }, h(PlayIcon, {})),
        !isCompact && isGM && h('button', { class: 'ie__remove', 'aria-label': `Remove ${entry.name} from initiative`,
        title: 'Remove from initiative', onClick: onRemove, onPointerDown: (e) => e.stopPropagation() }, '×'),
        // Chevron toggle: inactive rows collapse to name + HP by
        // default; click reveals the rest (AC, conditions, HP nudgers,
        // etc.). Active rows hide the chevron since they always show
        // the full body.
        !isCurrent && typeof onExpand === 'function' && h('button', {
          class: 'ie__expand-toggle',
          'aria-expanded': String(isExpanded),
          'aria-label': isExpanded ? `Collapse ${entry.name} details` : `Expand ${entry.name} details`,
          title: isExpanded ? 'Hide details' : 'Show details',
          onClick: (e) => { e.stopPropagation(); onExpand(entry.token_id); },
          onPointerDown: (e) => e.stopPropagation(),
        }, isExpanded ? '▴' : '▾'),
      ]),
      canControl && h('div', { class: 'ie__action-row' }, [
        ...actionEconomy.map(ae => h('button', {
          key: ae.key,
          class: `ie__action-pip${entry[ae.key] ? ' ie__action-pip--used' : ''}`,
          'aria-pressed': String(!!entry[ae.key]),
          title: ae.title,
          onClick: (e) => { e.stopPropagation(); ui.toggleCombatAction(ae.key); },
          onPointerDown: (e) => e.stopPropagation(),
        }, ae.label)),
        !bannerOwns && h('button', { class: 'ie__end-turn', 'aria-label': 'End turn', onClick: (e) => { e.stopPropagation(); ui.nextTurn(); }, onPointerDown: (e) => e.stopPropagation() }, [h(PlayIcon, {}), ' End turn']),
      ]),
    ]),
  ]);
}
