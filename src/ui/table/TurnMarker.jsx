/**
 * The button that passes the turn, and the pegs beside it. A spent peg is an
 * empty hole. Between fights a GM starts one here.
 */
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import { initiativeSignal } from '../../state/signals.js';
import { StartCombatButton } from '../InitiativeBar.jsx';
import { ToolMenu } from '../toolbar/ToolMenu.jsx';
import { ResourcePool } from '../character-sheet-sections/tracks.js';
import { turnHolder, turnBeads } from './seat.js';

const MAX_BEADS = 10;

// One button for every state, so a focused marker keeps focus when the turn passes.
function Marker({ holder, isGM, onEnd }) {
  const saving = useRef(false);
  const name = holder.name ?? 'Someone';
  const end = async () => {
    if (!holder.canEnd || saving.current) return;
    saving.current = true;
    try {
      await onEnd();
    } finally {
      saving.current = false;
    }
  };
  const label = isGM ? 'Next turn' : holder.mine ? 'End turn' : `${name} has the turn`;
  return h('button', {
    type: 'button', class: 'turn-marker', 'data-tour': 'turn-marker', 'data-can-end': String(holder.canEnd),
    'aria-label': label, title: isGM ? `End the turn of ${name}` : label, 'aria-disabled': String(!holder.canEnd), onClick: end,
  }, holder.canEnd ? label : [h('b', null, name), h('span', null, ' has it')]);
}

const fightItems = (ui) => [
  { key: 'prev', label: 'Previous turn', hint: '[', title: 'Previous turn ([)', attrs: { 'data-action': 'prev-turn' }, run: () => ui.prevTurn() },
  { key: 'end', label: 'End combat', title: 'End combat', danger: true, run: () => ui.endCombat() },
];

function Beads({ ui, beads, canPress }) {
  return h('div', { class: 'turn-beads', role: 'group', 'aria-label': 'Actions this turn' },
    beads.map(({ key, title, spent }) => (canPress
      ? h('button', {
        key, type: 'button', class: 'turn-bead', 'aria-pressed': String(spent), onClick: () => ui.toggleCombatAction(key),
      }, [h('i', { 'data-spent': String(spent) }), title])
      : h('span', { key, class: 'turn-bead' }, [
        h('i', { 'data-spent': String(spent) }), title, spent && h('span', { class: 'sr-only' }, ', spent'),
      ]))));
}

function Pool({ ui, entity, config }) {
  const have = Number(entity[config.field] ?? 0);
  const size = Math.min(MAX_BEADS, Math.max(have, Number(entity[config.max_field] ?? 0)));
  return h('div', { class: 'turn-pool' }, [
    h('span', { class: 'pool-beads', 'aria-hidden': 'true' },
      Array.from({ length: size }, (_, i) => h('i', { key: i, 'data-spent': String(i >= have) }))),
    h(ResourcePool, { ui, character: entity, config }),
  ]);
}

export function TurnMarker({ ui, entity, pools, canStart = false }) {
  const initiative = initiativeSignal.value;
  const holder = turnHolder(ui.state, initiative, ui._isMyCombatTurn());
  const beads = turnBeads(ui.state, initiative, holder?.canEnd);
  const start = canStart && !holder;
  if (!holder && !start && pools.length === 0) return null;
  return h('div', { class: 'turn-area' }, [
    h('div', { class: 'turn-area__beads', key: 'beads' }, [
      beads.length > 0 && h(Beads, { key: 'actions', ui, beads, canPress: holder?.canEnd }),
      ...pools.map((config) => h(Pool, { key: config.field, ui, entity, config })),
    ]),
    holder && h(Marker, { key: 'marker', holder, isGM: ui.state.isGM(), onEnd: () => ui.nextTurn() }),
    holder && ui.state.isGM() && h(ToolMenu, {
      key: 'fight', menuId: 'fight-menu', menuLabel: 'Fight controls', items: fightItems(ui),
      button: { icon: '⋯', class: 'turn-menu', 'aria-label': 'Fight controls', title: 'Previous turn and End combat' },
    }),
    start && h(StartCombatButton, { key: 'start', ui, class: 'turn-marker turn-marker--start' }),
  ]);
}
