/**
 * Name cards down the left edge: the turn order in a fight, the party
 * outside one. Join requests land here too, where the GM sees them.
 */
import { h } from 'preact';
import { charactersSignal, initiativeSignal } from '../../state/signals.js';
import { Avatar } from '../Avatar.jsx';
import { InitiativeBar } from '../InitiativeBar.jsx';
import { dropForPlayer } from '../handout-readers.js';
import { KnockRequests } from '../KnockRequests.jsx';
import { harmOf } from './seat.js';
import { isAreaLocked } from '../guides/guide-view.js';

function PartyCards({ ui }) {
  const party = [...charactersSignal.value.values()];
  if (party.length === 0) return null;
  return h('ul', { class: 'party-cards', 'aria-label': 'Party' }, party.map((c) => {
    const harm = harmOf(ui.state.settings?.systemConfig, c);
    return h('li', {
      key: c.id, class: 'party-card', ...dropForPlayer(ui, c.player_user_id || c.claimed_by_user_id),
    }, [
      h(Avatar, { imageUrl: c.image_url, name: c.name, color: c.color, size: 32 }),
      h('span', { class: 'party-card__name' }, c.name || 'Unnamed character'),
      harm && h('span', { class: 'party-card__hp', title: harm.label }, `${harm.value} / ${harm.max}`),
    ]);
  }));
}

/** `inFolder` is a desktop table, whose edge folder holds the fight's controls. */
export function TurnCards({ ui, inFolder = false }) {
  const fighting = !!initiativeSignal.value.active;
  return h('div', { class: 'turn-cards', tabindex: -1 }, [
    h(KnockRequests, { ui, key: 'knocks' }),
    !fighting && h(PartyCards, { ui, key: 'party' }),
    !isAreaLocked(ui, 'combat') && h(InitiativeBar, { ui, vertical: true, inFolder, key: 'init' }),
  ]);
}
