/** "Who are you?": the cards a player without a character picks from. */
import { h, Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { charactersSignal } from '../../state/signals.js';
import { ErrorType, VTTError, showErrorNotification } from '../../utils/errorHandling.js';
import { Avatar } from '../Avatar.jsx';
import { EyeIcon, PencilIcon } from '../icons/index.jsx';
import { isUnowned } from '../entity/ownership.js';
import { readyCharacter, useReadyCharacters } from './ready-characters.js';

function PickCard({ name, concept = '', about, icon, disabled = false, onPick }) {
  return h('div', { class: 'hand-slot' }, h('button', { type: 'button', class: 'hand-card table-paper pick-card', disabled, onClick: onPick }, [
    icon,
    h('b', { class: 'hand-card__name' }, name),
    concept && h('span', null, concept),
    h('span', { class: 'hand-card__cost' }, about),
  ]));
}

const face = (name, imageUrl = null) => h(Avatar, { name, imageUrl, size: 40 });

export function PickCharacter({ ui, onWatch }) {
  const characters = [...charactersSignal.value.values()];
  const names = new Set(characters.map((c) => c.name));
  const prepared = characters.filter(isUnowned);
  const ready = useReadyCharacters(ui.state.settings?.system).filter((c) => !names.has(c.name));
  const [saving, setSaving] = useState(false);

  const take = async (entry) => {
    setSaving(true);
    const id = `char-${crypto.randomUUID()}`;
    try {
      await ui.state.updateCharacter(id, readyCharacter(entry, ui.widgetManager.userId, id));
      ui._toast(`${entry.name} is yours.`, 'success');
    } catch (e) {
      setSaving(false);
      showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Could not save your character', e));
    }
  };

  return h(Fragment, null, [
    h('section', { class: 'sheet-card table-paper', 'aria-label': 'Who are you?', key: 'paper' }, [
      h('h2', { class: 'gm-paper__title' }, 'Who are you?'),
      h('p', { class: 'sheet-card__empty' }, 'Pick a card and it becomes your sheet.'),
      h('p', { class: 'sheet-card__empty' }, 'You can change it or make your own at any time.'),
    ]),
    h('section', { class: 'hand hand--pick', 'aria-label': 'Characters', key: 'cards' }, [
      h('div', { class: 'hand__bar table-paper' }, h('b', null, 'Pick a card')),
      h('div', { class: 'hand__cards' }, [
        ...prepared.map((c) => h(PickCard, {
          key: c.id, name: c.name, concept: [c.class_level, c.species].filter(Boolean).join(', '), about: 'Prepared by your GM',
          icon: face(c.name, c.image_url), onPick: () => ui.claimCharacter(c.id),
        })),
        ...ready.map((c) => h(PickCard, {
          key: c.name, name: c.name, concept: [c.fields.species, c.fields.class_level].filter(Boolean).join(', '), about: c.about,
          icon: face(c.name), disabled: saving, onPick: () => take(c),
        })),
        h(PickCard, { key: 'make', name: 'Make your own', about: 'The app asks, step by step', icon: h(PencilIcon, {}), onPick: () => ui.showCharacterWizard() }),
        h(PickCard, { key: 'watch', name: 'Just watch', about: 'Sit in, and pick later', icon: h(EyeIcon, {}), onPick: onWatch }),
      ]),
    ]),
  ]);
}
