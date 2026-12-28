/**
 * Slim horizontal turn-order strip pinned
 * beneath the map in Combat mode.
 *
 * Each combatant: 7px color dot (or token avatar later) + name + HP
 * fraction + a 3px HP bar in the token color. Active combatant gets
 * `background: --color-background-warning` (matches matrix_vtt_mockup
 * `.ie.cur`). GM gets a small `End Turn` button at the right edge.
 *
 * Reads initiativeSignal + tokensSignal. The GM reorders rows here by
 * drag or arrow keys, the same moves the full tracker offers.
 */

import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { DndContext, closestCenter, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import {
  SortableContext, horizontalListSortingStrategy, useSortable,
} from '@dnd-kit/sortable';
import { CSS as DndCSS } from '@dnd-kit/utilities';
import { initiativeSignal, tokensSignal } from '../state/signals.js';
import { Avatar } from './Avatar.jsx';
import { EndCombatIcon } from './icons/index.jsx';
import { keyReorderTarget } from './combat/initiative-keys.js';
import { initiativeDragAnnouncements } from './combat/initiative-announcements.js';
import { filterVisibleOrder } from './combat/combat-visibility.js';
import { canRollInitiative } from './combat/initiative-entry.js';
import { isTokenHpVisible } from '../utils/token-visibility.js';
import { getHPZone } from '../utils/format.js';
import { TOKEN_COLORS } from '../utils/ui-constants.js';
import { dropForPlayer } from './handout-readers.js';
import { bannerOwnsTurnControls } from './combat/your-turn.js';
import { harmSummary } from './harm-summary.js';

const REORDER_HINT_ID = 'combat-init-strip-reorder-hint';

function HpBar({ entry, color }) {
  const hp = Number(entry?.hp_current ?? 0);
  const max = Number(entry?.hp_max ?? 0);
  const pct = max > 0 ? Math.max(0, Math.min(100, (hp / max) * 100)) : 0;
  return h('div', {
    class: 'combat-init-strip__hpbar combat-init-strip__hp-bar',
    role: 'meter',
    'aria-label': 'HP',
    'aria-valuenow': hp,
    'aria-valuemin': 0,
    'aria-valuemax': max,
    'data-zone': getHPZone(entry),
  },
    h('div', {
      class: 'combat-init-strip__hpbar-fill',
      style: `width:${pct}%;background:${color};`,
    }),
  );
}

function rowKey(entry, i) {
  return entry.token_id || `${entry.name || 'unknown'}-${entry.initiative ?? i}`;
}

function StripRow({ ui, entry, index, count, isCurrent, isGM, Card, onMoved }) {
  const id = rowKey(entry, index);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !isGM });
  const token = entry?.token_id ? ui.state.tokens.get(entry.token_id) : null;
  const color = token?.color || 'var(--color-text-tertiary)';
  const showHp = token ? isTokenHpVisible(ui?.state, token, isGM) : isGM;
  // A token without hit points shows the harm its ruleset draws on the map.
  const otherHarm = showHp && entry.hp_max == null && token ? harmSummary(ui.state.settings?.systemConfig, token) : null;

  const onKeyDown = (e) => {
    if (Card && e.key === 'Enter' && e.target === e.currentTarget) {
      e.currentTarget.querySelector('.name-card__open')?.click();
      return;
    }
    const target = keyReorderTarget(e.key, index, count);
    if (target === null) return;
    e.preventDefault();
    onMoved(id, index);
    ui.reorderInitiative?.(index, target);
  };

  const canRoll = Card && canRollInitiative(entry, token, isGM, ui.state.widgetManager?.userId);
  const rowRef = useRef(/** @type {HTMLElement | null} */ (null));
  const couldRoll = useRef(canRoll);
  // The Roll button leaves once rolled, and takes the focus with it. A GM's row takes it, a player's row cannot, so the strip does.
  useEffect(() => {
    const lost = couldRoll.current && !canRoll && (!document.activeElement || document.activeElement === document.body);
    couldRoll.current = canRoll;
    const row = rowRef.current;
    if (lost) (row?.hasAttribute('tabindex') ? row : row?.closest('.combat-init-strip'))?.focus();
  }, [canRoll]);

  const gmProps = isGM ? {
    ...attributes,
    ...listeners,
    role: undefined,
    'aria-roledescription': undefined,
    tabindex: 0,
    'aria-describedby': REORDER_HINT_ID,
    onKeyDown,
  } : {};

  return h('li', {
    ref: (node) => { setNodeRef(node); rowRef.current = node; },
    class: `combat-init-strip__row${isDragging ? ' combat-init-strip__row--dragging' : ''}`,
    style: { transform: DndCSS.Transform.toString(transform), transition },
    'data-row-key': id,
    'data-index': index,
    'data-current': String(isCurrent),
    'aria-current': isCurrent ? 'true' : 'false',
    ...dropForPlayer(ui, token?.owner_user_id),
    ...gmProps,
  }, [
    Card ? h(Card, { ui, entry, token, large: isCurrent }) : [h(Avatar, {
      imageUrl: token?.image_url,
      name: entry.name,
      color: token?.color || TOKEN_COLORS.BODY_FALLBACK,
      size: 20,
    }),
    h('span', { class: 'combat-init-strip__name' }, entry.name || '-'),
    showHp && entry.hp_max != null && h('span', { class: 'combat-init-strip__hp' },
      `${entry.hp_current ?? '?'}/${entry.hp_max}`),
    showHp && entry.hp_max != null && h(HpBar, { entry, color }),
    otherHarm && h('span', { class: 'combat-init-strip__hp' }, otherHarm)],
    canRoll && h('button', {
      type: 'button',
      class: 'dbt dbt--compact combat-init-strip__roll',
      'aria-label': `Roll initiative for ${entry.name}`,
      onClick: () => ui.rollMyInitiative(entry.token_id),
      // The sensors start on mouse and touch presses, so the card does not hear these.
      onMouseDown: (e) => e.stopPropagation(),
      onTouchStart: (e) => e.stopPropagation(),
    }, 'Roll'),
  ]);
}

/** @param {{ ui: any, Card?: any, inFolder?: boolean }} props `Card` draws each combatant in Table, where the rows are name cards. */
export function CombatInitiativeStrip({ ui, Card = null, inFolder = false }) {
  initiativeSignal.value;
  tokensSignal.value;
  const listRef = useRef(null);
  const moved = useRef(null);
  // A finger must hold first, so that a swipe along the strip scrolls it.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  // Keyed rows move in the DOM when the order changes, and a moved node
  // loses focus, so the row the GM just moved takes it back.
  useEffect(() => {
    const pending = moved.current;
    if (!pending) return;
    const row = listRef.current?.querySelector(`[data-row-key="${CSS.escape(pending.id)}"]`);
    if (!row) return;
    if (document.activeElement !== row) row.focus();
    if (Number(row.dataset.index) !== pending.from) moved.current = null;
  });

  const init = ui?.state?.initiative;
  // A long row of cards scrolls, so the card with the turn comes into view.
  useEffect(() => {
    if (Card) listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [!!Card, init?.active, init?.current_index]);

  if (!init?.active) return null;

  const { order = [], current_index, round } = init;
  const isGM = typeof ui?.state?.isGM === 'function' ? ui.state.isGM() : false;
  const visible = filterVisibleOrder(ui?.state, order, isGM);
  const myTurn = typeof ui?._isMyCombatTurn === 'function' ? ui._isMyCombatTurn() : false;
  // In Table the rows are name cards, and the turn marker ends turns.
  const canEndTurn = !Card && (isGM || (myTurn && !bannerOwnsTurnControls(ui?.state, init)));
  const onMoved = (id, from) => { moved.current = { id, from }; };

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const ids = order.map(rowKey);
    const from = ids.indexOf(active.id);
    const to = ids.indexOf(over.id);
    if (from !== -1 && to !== -1) ui.reorderInitiative?.(from, to);
  };

  const announcements = initiativeDragAnnouncements(
    (id) => visible.find(({ entry, index }) => rowKey(entry, index) === id)?.entry?.name ?? 'combatant',
  );

  return h('div', {
    class: 'combat-init-strip',
    'data-tour': 'initiative',
    role: 'group',
    'aria-label': 'Initiative order',
    tabindex: -1,
  }, [
    h('div', { class: 'combat-init-strip__meta' }, [
      h('span', { class: 'combat-init-strip__round' }, `R${round || 1}`),
      h('span', { id: 'turn-timer', class: 'turn-timer combat-init-strip__timer' }, '0:00'),
    ]),
    isGM && h('span', { id: REORDER_HINT_ID, class: 'sr-only' },
      `To change the order, drag or use the arrow keys.${Card ? ' Enter opens the sheet.' : ''}`),
    h(DndContext, { sensors, collisionDetection: closestCenter, onDragEnd, accessibility: { announcements } },
      h(/** @type {any} */ (SortableContext), {
        items: visible.map(({ entry, index }) => rowKey(entry, index)),
        strategy: horizontalListSortingStrategy,
      },
        h('ol', { ref: listRef, class: 'combat-init-strip__list', role: 'list' },
          visible.map(({ entry, index }) => h(StripRow, {
            key: rowKey(entry, index),
            ui,
            entry,
            index,
            count: visible.length,
            isCurrent: index === current_index,
            isGM,
            Card,
            onMoved,
          }))))),
    !inFolder && h('div', { class: 'combat-init-strip__actions', 'data-tour': 'combat-actions' }, [
      isGM && h('button', {
        type: 'button',
        class: 'dbt dbt--compact combat-init-strip__prev-turn',
        'data-action': 'prev-turn',
        'aria-label': 'Previous turn',
        title: 'Previous turn ([)',
        onClick: () => ui.prevTurn?.(),
      }, 'Previous turn'),
      canEndTurn && h('button', {
        type: 'button',
        class: 'dbt combat-init-strip__end-turn',
        'data-action': 'end-turn',
        'aria-label': 'End turn',
        title: 'End turn (])',
        onClick: () => ui.nextTurn?.(),
      }, 'End turn'),
      isGM && h('button', {
        type: 'button',
        class: 'dbt dbt--compact combat-init-strip__stop-btn',
        'aria-label': 'End combat',
        title: 'End combat',
        onClick: () => ui.endCombat?.(),
      }, h(EndCombatIcon, {})),
    ]),
  ]);
}
