/** Everyone in the game as one list: the party, then the GM's NPCs or a player's companions. A press on a name opens the sheet. */
import { h } from 'preact';
import { charactersSignal, npcsSignal, settingsSignal } from '../../state/signals.js';
import { ENTITY_TYPES } from '../../utils/constants.js';
import { Avatar } from '../Avatar.jsx';
import { entitySubtitle } from '../EntityList.jsx';
import { KnockRequests } from '../KnockRequests.jsx';
import { SrdButton } from '../TabToolbar.jsx';
import { isUnowned } from '../entity/ownership.js';
import { EditIcon, TrashIcon } from '../icons/index.jsx';
import { cardFields } from './name-card.js';

const byName = (map) => [...map.values()].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));

function Person({ ui, entity, isPC }) {
  const { id } = entity;
  const name = entity.name || (isPC ? 'Unnamed character' : 'Unnamed NPC');
  const { harm, defence } = cardFields(ui, { entity });
  const line = [entitySubtitle(entity, isPC), defence && `${defence.label} ${defence.value}`].filter(Boolean).join(' · ');
  // The GM assigns characters on the sheet, so only players claim here.
  const claimable = isPC && isUnowned(entity) && !ui.state.isGM();
  const canEdit = ui.state.canEditEntity(entity);
  return h('li', { class: 'person' }, [
    h(Avatar, { imageUrl: entity.image_url, name, size: 30 }),
    h('button', { type: 'button', class: 'person__name', onClick: () => (isPC ? ui.selectCharacterById(id) : ui.selectNPCById(id)) }, name),
    harm && h('span', { class: 'person__harm' }, [harm.label, harm.text].filter(Boolean).join(' ')),
    h('small', { class: 'person__line' }, line),
    h('span', { class: 'person__acts' }, [
      claimable && h('button', { type: 'button', class: 'dbt', 'aria-label': `Claim ${name}`, onClick: () => ui.claimCharacter(id) }, 'Claim'),
      canEdit && h('button', {
        type: 'button', class: 'person__act', 'aria-label': `Edit ${name}`, title: 'Edit', onClick: () => (isPC ? ui.showEditCharacterForm(id) : ui.showEntityForm(ENTITY_TYPES.NPC, id)),
      }, h(EditIcon, {})),
      canEdit && h('button', {
        type: 'button', class: 'person__act', 'aria-label': `Delete ${name}`, title: 'Delete', onClick: () => (isPC ? ui.deleteCharacter(id) : ui.deleteNPC(id)),
      }, h(TrashIcon, {})),
    ]),
  ]);
}

function Group({ ui, title, people, isPC = false, hint = '', children = null }) {
  return h('div', { class: 'people__group' }, [
    h('header', { class: 'people__head' }, [h('h3', null, title), children]),
    people.length > 0
      ? h('ul', null, people.map((entity) => h(Person, { key: entity.id, ui, entity, isPC })))
      : h('p', { class: 'gm-paper__hint' }, hint),
  ]);
}

export function PeoplePaper({ ui }) {
  charactersSignal.value; npcsSignal.value; settingsSignal.value;
  const isGM = ui.state.isGM();
  const npcs = byName(ui.state.npcs);
  const companions = npcs.filter((n) => n.controlled_by && n.controlled_by === ui.widgetManager?.userId);
  return h('section', { class: 'gm-paper people', 'aria-label': 'People' }, [
    h(KnockRequests, { ui }),
    h(Group, {
      ui, title: 'Party', people: byName(ui.state.characters), isPC: true,
      hint: isGM ? 'Characters appear here once you or your players make one.' : 'Make a character, or wait for the GM to give you one.',
    }, h('button', { type: 'button', class: 'dbt', onClick: () => ui.showCharacterWizard() }, 'Create character')),
    isGM && h(Group, { ui, title: 'NPCs', people: npcs, hint: 'Only you see this list.' }, [
      h(SrdButton, { ui, kind: 'monster', label: 'SRD', class: 'dbt' }),
      h('button', { type: 'button', class: 'dbt', onClick: () => ui.showAddNPCForm() }, 'Add NPC'),
    ]),
    !isGM && companions.length > 0 && h(Group, { ui, title: 'Companions', people: companions }),
  ]);
}
