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
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS as DndCSS } from '@dnd-kit/utilities';
import { initiativeSignal, tokensSignal } from '../state/signals.js';
import { Avatar } from './Avatar.jsx';
import { EndCombatIcon } from './icons/index.jsx';
import { keyReorderTarget } from './combat/initiative-keys.js';
import { initiativeDragAnnouncements } from './combat/initiative-announcements.js';
import { filterVisibleOrder } from './combat/combat-visibility.js';
import { isTokenHpVisible } from '../utils/token-visibility.js';
import { getHPZone } from '../utils/format.js';
import { bannerOwnsTurnControls } from './combat/your-turn.js';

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

function StripRow({ ui, entry, index, count, isCurrent, isGM, onMoved }) {
  const id = rowKey(entry, index);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !isGM });
  const token = entry?.token_id ? ui.state.tokens.get(entry.token_id) : null;
  const color = token?.color || 'var(--color-text-tertiary)';
  const showHp = token ? isTokenHpVisible(ui?.state, token, isGM) : isGM;

  const onKeyDown = (e) => {
    const target = keyReorderTarget(e.key, index, count);
    if (target === null) return;
    e.preventDefault();
    onMoved(id, index);
    ui.reorderInitiative?.(index, target);
  };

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
    ref: setNodeRef,
    class: `combat-init-strip__row${isDragging ? ' combat-init-strip__row--dragging' : ''}`,
    style: { transform: DndCSS.Transform.toString(transform), transition },
    'data-row-key': id,
    'data-index': index,
    'data-current': String(isCurrent),
    'aria-current': isCurrent ? 'true' : 'false',
    ...gmProps,
  }, [
    h(Avatar, {
      imageUrl: token?.image_url,
      name: entry.name,
      color,
      size: 20,
    }),
    h('span', { class: 'combat-init-strip__name' }, entry.name || '-'),
    showHp && entry.hp_max != null && h('span', { class: 'combat-init-strip__hp' },
      `${entry.hp_current ?? '?'}/${entry.hp_max}`),
    showHp && entry.hp_max != null && h(HpBar, { entry, color }),
  ]);
}

export function CombatInitiativeStrip({ ui }) {
  initiativeSignal.value;
  tokensSignal.value;
  const listRef = useRef(null);
  const moved = useRef(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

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
  if (!init?.active) return null;

  const { order = [], current_index, round } = init;
  const isGM = typeof ui?.state?.isGM === 'function' ? ui.state.isGM() : false;
  const visible = filterVisibleOrder(ui?.state, order, isGM);
  const myTurn = typeof ui?._isMyCombatTurn === 'function' ? ui._isMyCombatTurn() : false;
  const canEndTurn = isGM || (myTurn && !bannerOwnsTurnControls(ui?.state, init));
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
      'To change the order, drag or use the arrow keys.'),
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
            onMoved,
          }))))),
    h('div', { class: 'combat-init-strip__actions', 'data-tour': 'combat-actions' }, [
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
