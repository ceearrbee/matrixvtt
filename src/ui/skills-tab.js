/**
 * Skills tab component and rendering.
 */

import { h } from 'preact';
import { useRef } from 'preact/hooks';
import * as v from 'valibot';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { confirm } from './confirm-dialogs.jsx';
import { saveCharacterField } from './child-entity-crud.js';
import { reqText, optInt } from '../utils/form-schemas.js';
import { Field } from './form-kit/Field.jsx';
import { FormFooter } from './form-kit/FormFooter.jsx';
import { useFormSubmit } from './form-kit/useFormSubmit.js';

export async function cycleSkillProficiency(ui, skillKey) {
  const character = ui.state.getCurrentCharacter();
  if (!character || !ui.state.canEditEntity(character)) return;
  const charId  = ui.state.getCurrentCharacterId();
  const profs   = new Set(character.skill_proficiencies ?? []);
  const experts = new Set(character.skill_expertise ?? []);
  if (experts.has(skillKey)) {
    experts.delete(skillKey);
    profs.delete(skillKey);
  } else if (profs.has(skillKey)) {
    experts.add(skillKey);
  } else {
    profs.add(skillKey);
  }
  const updated = { ...character, skill_proficiencies: Array.from(profs), skill_expertise: Array.from(experts) };
  await saveCharacterField(ui, charId, updated, 'Failed to save skill proficiency');
}

const SKILL_FIELDS = { key: { id: 'skill-key' }, bonus: { id: 'skill-bonus', type: 'int' } };
const skillSchema = v.object({ key: reqText('Skill name'), bonus: optInt('Bonus') });
const skillKeyOf = (name) => name.trim().toLowerCase().replace(/\s+/g, '_');

function SkillOverrideForm({ ui, character, existingKey, onClose }) {
  const isEdit = existingKey !== null;
  const existing = isEdit ? (character.skills ?? {})[existingKey] : 0;
  const formRef = useRef(null);

  const save = ({ key, bonus }) => {
    const charId = ui.state.getCurrentCharacterId();
    const updated = { ...character, skills: { ...character.skills, [skillKeyOf(key)]: bonus ?? 0 } };
    return saveCharacterField(ui, charId, updated, 'Failed to save skill override');
  };
  const { onSubmit, busy } = useFormSubmit({
    formRef, fields: SKILL_FIELDS, schema: skillSchema, save, onClose,
    action: isEdit ? 'save the skill' : 'add the skill',
  });

  return h('form', { id: 'skill-override-form', ref: formRef, onSubmit, noValidate: true }, [
    h('div', { class: 'form-row' }, [
      h(Field, { id: 'skill-key', label: 'Skill name', required: true }, (attrs) =>
        h('input', { ...attrs, type: 'text', defaultValue: isEdit ? existingKey : '', readOnly: isEdit })),
      h(Field, { id: 'skill-bonus', label: 'Bonus' }, (attrs) =>
        h('input', { ...attrs, type: 'number', defaultValue: existing })),
    ]),
    h(FormFooter, { submitLabel: isEdit ? 'Save skill' : 'Add skill', onCancel: onClose, busy }),
  ]);
}

export function showAddSkillOverrideForm(ui, existingKey = null) {
  const character = ui.state.getCurrentCharacter();
  if (!character) return;
  const isEdit = existingKey !== null;
  openModal((close) =>
    h(Modal, { id: 'skill-override-modal', title: isEdit ? 'Edit skill' : 'Add skill', maxWidth: '360px', autoFocusSelector: isEdit ? '#skill-bonus' : '#skill-key', guardUnsaved: true, onClose: close },
      h(SkillOverrideForm, { ui, character, existingKey, onClose: close }),
    ),
  );
}

export async function deleteSkillOverride(ui, skillKey) {
  const character = ui.state.getCurrentCharacter();
  if (!character || !ui.state.canEditEntity(character)) return;
  const charId = ui.state.getCurrentCharacterId();
  const label = skillKey.replace(/_/g, ' ');
  confirm(
    h('span', null, ['Delete skill override ', h('strong', null, label), ' from ', h('strong', null, character.name ?? 'this character'), '?']),
    async () => {
      const skills = { ...character.skills };
      delete skills[skillKey];
      const updated = { ...character, skills };
      await saveCharacterField(ui, charId, updated, 'Failed to save character');
    },
    { title: 'Delete skill override', confirmText: 'Delete', confirmClass: 'dbt--danger' },
  );
}
