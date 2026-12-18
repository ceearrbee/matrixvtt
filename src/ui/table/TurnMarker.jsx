/**
 * The End turn button and the dots beside it. The button names whoever has
 * the turn. A spent dot is an empty ring.
 */
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import { initiativeSignal } from '../../state/signals.js';
import { ResourcePool } from '../character-sheet-sections/tracks.js';
import { turnHolder, turnBeads } from './seat.js';

const MAX_BEADS = 10;

// One button for every state, so a focused marker keeps focus when the turn passes.
function Marker({ holder, onEnd }) {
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
  const label = holder.mine ? 'End turn' : holder.canEnd ? `End the turn of ${name}` : `${name} has the turn`;
  return h('button', {
    type: 'button', class: 'turn-marker', 'data-tour': 'turn-marker', 'data-mine': String(holder.mine),
    'aria-label': label, title: label, 'aria-disabled': String(!holder.canEnd), onClick: end,
  }, holder.mine ? 'End turn' : [h('b', null, name), ' has it']);
}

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

export function TurnMarker({ ui, entity, pools }) {
  const initiative = initiativeSignal.value;
  const holder = turnHolder(ui.state, initiative, ui._isMyCombatTurn());
  const beads = turnBeads(ui.state, initiative, holder?.canEnd);
  if (!holder && pools.length === 0) return null;
  return h('div', { class: 'turn-area table-paper' }, [
    holder && h(Marker, { key: 'marker', holder, onEnd: () => ui.nextTurn() }),
    h('div', { class: 'turn-area__beads', key: 'beads' }, [
      beads.length > 0 && h(Beads, { key: 'actions', ui, beads, canPress: holder?.canEnd }),
      ...pools.map((config) => h(Pool, { key: config.field, ui, entity, config })),
    ]),
  ]);
}
