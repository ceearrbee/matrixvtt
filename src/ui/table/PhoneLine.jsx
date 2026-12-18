/** One line above your cards on a phone: harm, conditions and what is left of the turn. */
import { h } from 'preact';
import { initiativeSignal } from '../../state/signals.js';
import { conditionLabel } from '../../state/rulesets.js';
import { seatSections, seatToken, trackSummary, turnBeads, turnHolder } from './seat.js';
import { showPane } from './phone-panes.js';

function ConditionButton({ ui, token }) {
  const conditions = token.conditions ?? [];
  if (conditions.length > 0) {
    const label = conditions.length > 1
      ? `${conditions.length} conditions`
      : conditionLabel(ui.state.settings?.systemConfig, conditions[0]);
    return h('button', { type: 'button', class: 'condition-tag', onClick: () => showPane('mine') }, label);
  }
  if (!ui.mapRenderer || token.map_id !== ui.state.map?.id) return null;
  return h('button', {
    type: 'button', class: 'condition-add', 'aria-label': 'Add condition', onClick: () => ui.mapRenderer.showConditionDialog(token.id),
  }, '+ Condition');
}

function TurnDots({ beads }) {
  const left = beads.filter((b) => !b.spent).map((b) => b.title).join(', ') || 'nothing';
  return h('span', { class: 'phone-line__dots', role: 'img', 'aria-label': `Left this turn: ${left}` },
    beads.map(({ key, title, spent }) => h('i', { key, 'data-spent': String(spent) }, title[0])));
}

export function PhoneLine({ ui, entity, lower }) {
  const { tracks, pools } = seatSections(ui.state.settings?.systemConfig, entity);
  const token = seatToken(ui.state, entity);
  const track = trackSummary(tracks, entity);
  const initiative = initiativeSignal.value;
  const beads = turnBeads(ui.state, initiative, turnHolder(ui.state, initiative, ui._isMyCombatTurn())?.canEnd);

  return h('div', { class: 'phone-line table-paper', role: 'group', 'aria-label': `${entity.name}, at a glance` }, [
    h('button', {
      key: 'track', type: 'button', class: 'phone-line__track', onClick: () => showPane('mine'),
      'aria-label': track ? `${track.label} ${track.value} of ${track.max}. Open the sheet` : 'Open the sheet',
    }, track ? [h('small', null, track.label), h('b', null, String(track.value)), h('small', null, `/ ${track.max}`)] : h('b', null, entity.name)),
    token && h(ConditionButton, { key: 'conditions', ui, token }),
    h('span', { key: 'space', class: 'phone-line__space' }),
    ...pools.slice(0, 1).map(({ field, label }) => h('span', {
      key: field, class: 'phone-line__dots', role: 'img', 'aria-label': `${label}: ${entity[field] ?? 0}`,
    }, h('i', null, String(entity[field] ?? 0)))),
    beads.length > 0 && h(TurnDots, { key: 'turn', beads }),
    lower && h('button', {
      key: 'lower', type: 'button', class: 'phone-line__lower', onClick: lower.onToggle,
      'aria-label': lower.low ? 'Raise your cards' : 'Lower your cards',
      title: lower.low ? 'Raise your cards' : 'Lower your cards',
    }, h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: lower.low ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7' }))),
  ]);
}
