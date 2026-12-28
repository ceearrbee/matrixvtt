/** A roll the GM asked for, in the story and beside the dice. The players it names answer with one press. */
import { h } from 'preact';
import { charactersSignal, settingsSignal } from '../../state/signals.js';
import { logVersionSignal } from '../../state/ui-signals.js';
import { userOwnsCharacter } from '../../state/reader.js';
import { answerRequest, findCheck, openRequestFor } from './requests.js';
import './ask.css';

export function RequestCard({ ui, request }) {
  logVersionSignal.value; charactersSignal.value; settingsSignal.value;
  const { state, widgetManager } = ui;
  const named = (request.character_ids ?? []).map((id) => state.characters.get(id)).filter(Boolean);
  const waiting = named.filter((c) => openRequestFor(ui.activityLog, c.id)?.action_id === request.action_id);
  const mine = waiting.filter((c) => userOwnsCharacter(state, widgetManager?.userId, c.id));
  const check = findCheck(state, mine[0] ?? named[0], request.check)?.label ?? '';
  const others = waiting.filter((c) => !mine.includes(c)).map((c) => c.name).join(', ');
  const what = ['Roll', check].filter(Boolean).join(' ');
  return h('div', { class: 'roll-request', role: 'group', 'aria-label': 'The GM asks for a roll' }, [
    h('div', { key: 'text', class: 'roll-request__text' }, [
      h('strong', { key: 'what' }, `${what}${request.target === undefined ? '' : `, target ${request.target}`}`),
      request.stake && h('span', { key: 'stake' }, `At stake: ${request.stake}.`),
      others && h('small', { key: 'others' }, `Waiting for ${others}.`),
    ]),
    ...mine.map((c) => h('button', {
      key: c.id, type: 'button', class: 'dbt btn-primary', 'aria-label': mine.length > 1 ? `${what} for ${c.name}` : what, onClick: () => answerRequest(ui, request, c),
    }, mine.length > 1 ? `Roll for ${c.name}` : 'Roll')),
  ]);
}

/** The request that waits for this user, if there is one. */
export function OpenRequest({ ui }) {
  logVersionSignal.value; charactersSignal.value;
  for (const id of ui.state.characters.keys()) {
    const request = userOwnsCharacter(ui.state, ui.widgetManager?.userId, id) && openRequestFor(ui.activityLog ?? [], id);
    if (request) return h(RequestCard, { ui, request });
  }
  return null;
}
