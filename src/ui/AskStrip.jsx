/** The strip across the top of both looks that puts what a player asks for to the GM, one ask at a time. */
import { h } from 'preact';
import { useEffect } from 'preact/hooks';
import { mapsSignal, pinsSignal, roomMapIdSignal, wallsSignal } from '../state/signals.js';
import { asksSignal } from '../state/ui-signals.js';
import { askTarget } from '../map/actions/ask-gm.js';
import { destinationMapName, runTravel } from '../map/actions/pin-travel.js';
import { setDoorOpen } from '../map/actions/door-actions.js';
import { memberDisplayName } from './member-name.js';
import { announce } from './notifications.js';

function questionOf(ui, ask, target) {
  const name = memberDisplayName(ui, ask.userId);
  if (ask.kind === 'door') return `${name} asks to open the marked door. Open it?`;
  const map = destinationMapName(ui.state, target);
  if (ask.userId === ui.state.widgetManager?.userId) return `Move the party to ${map}?`;
  return `${name} asks to go to ${map}. Move the party there?`;
}

export function AskStrip({ ui }) {
  pinsSignal.value; mapsSignal.value; roomMapIdSignal.value; wallsSignal.value;
  const ask = ui.state.isGM() ? asksSignal.value.find((a) => askTarget(ui.state, a)) : null;
  const target = ask && askTarget(ui.state, ask);
  const question = ask ? questionOf(ui, ask, target) : '';
  useEffect(() => { if (question) announce(ui, question); }, [question]);
  if (!ask) return null;
  const isDoor = ask.kind === 'door';
  const yes = () => {
    // The party leaves this map, so every ask ends. A door settles only the asks for it.
    asksSignal.value = isDoor ? asksSignal.value.filter((a) => a.targetId !== ask.targetId) : [];
    if (isDoor) setDoorOpen(ui.state, target, true);
    else runTravel(ui.mapRenderer, target);
  };
  const no = () => { asksSignal.value = asksSignal.value.filter((a) => a !== ask); };
  return h('div', { class: 'pause-strip', role: 'region', 'aria-label': isDoor ? 'Door' : 'Travel' }, [
    h('strong', { key: 'text' }, question),
    h('button', { key: 'yes', type: 'button', class: 'dbt btn-primary', onClick: yes }, 'Yes'),
    h('button', { key: 'no', type: 'button', class: 'dbt', onClick: no }, 'No'),
  ]);
}
