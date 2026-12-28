/**
 * Spell tab component and rendering.
 */

import { h } from 'preact';
import * as v from 'valibot';
import { FormReader, applyFieldErrors } from '../utils/forms.js';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { reqText, intRange } from '../utils/form-schemas.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { saveChildEntity, confirmDeleteChildEntity, saveCharacterField } from './child-entity-crud.js';
import { allocateEntityId } from '../utils/stable-id.js';
import { Section } from './form-kit/Section.jsx';
import { Field } from './form-kit/Field.jsx';
import { FormFooter } from './form-kit/FormFooter.jsx';
import { IconField } from './entity-form/IconField.jsx';

/**
 * Find the character's single active concentration spell (level ≥ 1, prepared, concentration=true).
 * Returns { id, spell } or null.
 */
export function getConcentratingSpell(character, spells) {
  for (const id of (character.spell_ids ?? [])) {
    const spell = spells.get(id);
    if (spell && spell.level >= 1 && spell.concentration && spell.prepared) {
      return { id, spell };
    }
  }
  return null;
}

export async function toggleSpellSlotPip(ui, level, index, used, total) {
  const character = ui.state.getCurrentCharacter();
  if (!character || !ui.state.canEditEntity(character)) return;
  const charId    = ui.state.getCurrentCharacterId();
  const newUsed   = index < used ? used - 1 : Math.min(total, index + 1);
  const spellSlots = { ...character.spell_slots };
  spellSlots[String(level)] = { total, used: Math.max(0, newUsed) };
  const updated = { ...character, spell_slots: spellSlots };
  await saveCharacterField(ui, charId, updated, 'Failed to update spell slots');
}

const SPELL_SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'];

const textInput = (defaultValue, placeholder = '') => (attrs) =>
  h('input', { type: 'text', ...attrs, placeholder, defaultValue });
const textArea = (defaultValue, rows, placeholder = '') => (attrs) =>
  h('textarea', { ...attrs, class: 'form-textarea', rows, placeholder, defaultValue });

const checkRow = (id, label, checked) => h('div', { class: 'form-group' },
  h('label', { class: 'form-check-row' }, [h('input', { type: 'checkbox', id, defaultChecked: checked }), label]));

function SpellForm({ ui, spellId, onClose }) {
  const isEdit = spellId !== null;
  const spell = isEdit ? ui.state.spells.get(spellId) : null;
  const value = (key) => (isEdit ? (spell[key] ?? '') : '');

  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const ok = isEdit ? await ui.updateSpell(form, spellId) : await ui.createSpell(form);
    if (ok !== false) onClose();
  };

  const level = String(isEdit ? spell.level : 0);
  const school = isEdit ? (SPELL_SCHOOLS.includes(spell.school ?? '') ? spell.school : 'Custom') : SPELL_SCHOOLS[0];

  return h('form', { id: 'spell-form', onSubmit }, [
    h(Section, { title: 'Basics' }, [
      h(Field, { id: 'spell-name', label: 'Name', required: true }, textInput(value('name'))),
      h(IconField, { prefix: 'spell', initial: value('image_url') }),
      h('div', { class: 'form-row' }, [
        h(Field, { id: 'spell-level', label: 'Level' }, (attrs) =>
          h('select', { ...attrs, class: 'form-select', defaultValue: level }, [
            h('option', { value: '0' }, 'Cantrip (0)'),
            ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => h('option', { value: String(l) }, String(l))),
          ])),
        h(Field, { id: 'spell-school', label: 'School' }, (attrs) =>
          h('select', { ...attrs, class: 'form-select', defaultValue: school }, [
            ...SPELL_SCHOOLS.map((s) => h('option', { value: s }, s)),
            h('option', { value: 'Custom' }, 'Custom'),
          ])),
      ]),
      h(Field, { id: 'spell-description', label: 'Description' }, textArea(value('description'), '4')),
    ]),
    h(Section, { title: 'Casting' }, [
      h('div', { class: 'form-row' }, [
        h(Field, { id: 'spell-casting-time', label: 'Casting time' }, textInput(value('casting_time'), '1 action')),
        h(Field, { id: 'spell-range', label: 'Range' }, textInput(value('range'), '30 feet')),
      ]),
      h('div', { class: 'form-row' }, [
        h(Field, { id: 'spell-duration', label: 'Duration' }, textInput(value('duration'), 'Instantaneous')),
        h(Field, { id: 'spell-components', label: 'Components', help: 'Verbal, somatic and material, e.g. V, S, M.' },
          textInput(value('components'))),
      ]),
      h('div', { class: 'form-row' }, [
        checkRow('spell-concentration', 'Concentration', isEdit && !!spell.concentration),
        checkRow('spell-ritual', 'Ritual', isEdit && !!spell.ritual),
      ]),
    ]),
    h(Section, { title: 'Damage and save', advanced: true }, h('div', { class: 'form-row' }, [
      h(Field, { id: 'spell-damage', label: 'Damage', help: 'Dice, e.g. 8d6.' }, textInput(value('damage'))),
      h(Field, { id: 'spell-damage-type', label: 'Damage type' }, textInput(value('damage_type'), 'fire')),
      h(Field, { id: 'spell-save', label: 'Save', help: 'Ability targets roll, e.g. dex.' }, textInput(value('save_ability'))),
    ])),
    h(Section, { title: 'At higher levels and source', advanced: true }, [
      h(Field, { id: 'spell-higher-level', label: 'At higher levels' },
        textArea(value('higher_level'), '2', 'When cast using a spell slot of 4th level or higher…')),
      h('div', { class: 'form-row' }, [
        h(Field, { id: 'spell-source', label: 'Source' }, textInput(value('source'), 'PHB')),
        h(Field, { id: 'spell-page', label: 'Page' }, textInput(value('page'), '241')),
      ]),
    ]),
    h(FormFooter, { submitLabel: isEdit ? 'Save spell' : 'Add spell', onCancel: onClose }),
  ]);
}

export function showSpellForm(ui, spellId = null) {
  const isEdit = spellId !== null;
  openModal((close) =>
    h(Modal, { id: 'spell-form-modal', title: isEdit ? 'Edit spell' : 'Add spell', maxWidth: '520px', autoFocusSelector: '#spell-name', guardUnsaved: true, onClose: close },
      h(SpellForm, { ui, spellId, onClose: close }),
    ),
  );
}

export function getSpellFormSchema() {
  const fields = {
    name:          { id: 'spell-name' },
    level:         { id: 'spell-level', type: 'int' },
    school:        'spell-school',
    casting_time:  'spell-casting-time',
    range:         'spell-range',
    duration:      'spell-duration',
    components:    'spell-components',
    description:   'spell-description',
    damage:        'spell-damage',
    damage_type:   'spell-damage-type',
    save_ability:  'spell-save',
    concentration: { id: 'spell-concentration', type: 'bool' },
    ritual:        { id: 'spell-ritual', type: 'bool' },
    higher_level:  'spell-higher-level',
    source:        'spell-source',
    page:          'spell-page',
    image_url:     { id: 'spell-image-url' },
  };
  const schema = v.object({
    name:  reqText('Spell name'),
    level: intRange('Level', 0, 9),
  });
  return { fields, schema };
}

export async function createSpell(ui, modal) {
  const character = ui.state.getCurrentCharacter();
  if (!character) { ui._toast('No character selected', 'info'); return false; }

  const { fields, schema } = getSpellFormSchema();
  const { values: spell, errors } = new FormReader(modal).validate(fields, schema);
  if (Object.keys(errors).length) {
    applyFieldErrors(modal, errors, fields);
    return false;
  }
  spell.prepared = false;

  const spellId = await allocateEntityId('spl', ui.state.spells);
  const charId  = ui.state.getCurrentCharacterId();
  const updated = { ...character, spell_ids: [...(character.spell_ids ?? []), spellId] };

  const ok = await saveChildEntity(ui, {
    eventType: EVENT_TYPES.SPELL,
    id: spellId, entity: spell, noun: 'spell', verb: 'create',
    parentUpdate: { charId, updated },
  });
  if (ok) ui._toast?.(`${character.name} now knows ${spell.name}.`, 'success');
  return true;
}

export async function updateSpell(ui, modal, spellId) {
  const existing = ui.state.spells.get(spellId);
  if (!existing) return false;
  const { fields, schema } = getSpellFormSchema();
  const { values, errors } = new FormReader(modal).validate(fields, schema);
  if (Object.keys(errors).length) {
    applyFieldErrors(modal, errors, fields);
    return false;
  }
  const spell = { ...existing, ...values };
  await saveChildEntity(ui, {
    eventType: EVENT_TYPES.SPELL,
    id: spellId, entity: spell, noun: 'spell', verb: 'update',
  });
  return true;
}

export async function deleteSpell(ui, spellId) {
  const spell = ui.state.spells.get(spellId);
  confirmDeleteChildEntity(ui, {
    eventType: EVENT_TYPES.SPELL,
    id: spellId, noun: 'spell', entityName: spell?.name,
    parentLinkField: 'spell_ids',
  });
}

export async function toggleSpellPrepared(ui, spellId) {
  const spell = ui.state.spells.get(spellId);
  if (!spell || !ui.state.canEditEntity(ui.state.getCurrentCharacter())) return;
  const updated = { ...spell, prepared: !spell.prepared };
  await saveChildEntity(ui, {
    eventType: EVENT_TYPES.SPELL,
    id: spellId, entity: updated, noun: 'spell', verb: 'save',
  });
}
