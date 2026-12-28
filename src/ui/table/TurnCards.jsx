/**
 * Name cards standing along the front edge of the table: the turn order in a
 * fight, the party outside one. Join requests land here too, where the GM sees them.
 */
import { h } from 'preact';
import { charactersSignal, initiativeSignal, tokensSignal } from '../../state/signals.js';
import { tokenForSheet } from '../act-as.js';
import { InitiativeBar } from '../InitiativeBar.jsx';
import { dropForPlayer } from '../handout-readers.js';
import { KnockRequests } from '../KnockRequests.jsx';
import { NameCard } from './NameCard.jsx';
import { isAreaLocked } from '../guides/guide-view.js';

function PartyCards({ ui }) {
  tokensSignal.value;
  const party = [...charactersSignal.value.values()];
  if (party.length === 0) return null;
  return h('ul', { class: 'party-cards', 'aria-label': 'Party' }, party.map((c) => h('li', {
    key: c.id, ...dropForPlayer(ui, c.player_user_id || c.claimed_by_user_id),
  }, h(NameCard, { ui, entity: c, token: tokenForSheet(ui.state, c.id) }))));
}

/** `inFolder` is a desktop table with a map, whose tools hold the fight's other controls. */
export function TurnCards({ ui, inFolder = false }) {
  const fighting = !!initiativeSignal.value.active;
  return h('div', { class: 'turn-cards', tabindex: -1 }, [
    h(KnockRequests, { ui, key: 'knocks' }),
    !fighting && h(PartyCards, { ui, key: 'party' }),
    !isAreaLocked(ui, 'combat') && h(InitiativeBar, { ui, Card: NameCard, inFolder, key: 'init' }),
  ]);
}
