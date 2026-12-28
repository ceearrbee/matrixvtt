/**
 * Character/NPC create/edit modal on the shared form kit.
 * Inputs are uncontrolled; submit logic in entity-manager reads the DOM.
 */

import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { Section } from './form-kit/Section.jsx';
import { Field } from './form-kit/Field.jsx';
import { FormFooter } from './form-kit/FormFooter.jsx';
import { VTTError, ErrorType, showErrorNotification } from '../utils/errorHandling.js';
import { ENTITY_TYPES, LIBRARY_KIND } from '../utils/constants.js';

import { renderFormFields } from './characterFormFields.js';
import { AttributeInputs } from './AttributeInputs.jsx';
import { librarySources } from './library/open-library.js';
import { LibraryBrowser } from './library/LibraryBrowser.jsx';
import { SpellcastingFields } from './entity-form/SpellcastingFields.jsx';
import { NPCFields, NPCMonsterDetails, NPCActions, HiddenFromPlayers } from './entity-form/NPCFields.jsx';
import { PortraitField } from './entity-form/PortraitField.jsx';
import { rulesetTracksHP, rulesetHasFormField, flattenFormFields } from './entity-form/system-fields.js';

function TypeSelector({ isPC, onChange }) {
  const radio = (value, label) => h('label', { class: 'form-check-row' }, [
    h('input', { type: 'radio', name: 'entity-type', value, checked: (value === ENTITY_TYPES.PC) === isPC, onChange: (e) => onChange(e.target.value) }),
    label,
  ]);
  return h(Section, { title: 'Entity type' },
    h('div', { style: 'display:flex;gap:var(--space-2xl);' }, [
      radio(ENTITY_TYPES.PC, 'Player character'),
      radio(ENTITY_TYPES.NPC, 'NPC/Monster'),
    ]));
}

const numberInput = (value, min) => (attrs) => h('input', { type: 'number', ...attrs, value, min });

function CommonBottomFields({ ui, entity, isEdit, npc = false }) {
  const systemConfig = ui.state.settings?.systemConfig;
  const showHP = rulesetTracksHP(systemConfig);
  const showAC = rulesetHasFormField(systemConfig, 'ac');
  const showSpeed = rulesetHasFormField(systemConfig, 'speed');
  return h('div', null, [
    (showHP || showAC || showSpeed) && h('div', { class: 'form-row' }, [
      showHP && h(Field, { id: 'entity-hp-max', label: 'Max HP' }, numberInput(isEdit ? entity.hp_max : 30, 1)),
      showAC && h(Field, { id: 'entity-ac', label: 'AC' }, numberInput(isEdit ? entity.ac : 10, 0)),
      showSpeed && h(Field, { id: 'entity-speed', label: 'Speed' }, numberInput(isEdit ? entity.speed : 30, 0)),
    ]),
    ...(npc ? renderFormFields(ui, entity, isEdit, { npc }) : []),
    h('div', { class: 'section-header' }, 'Attributes'),
    h(AttributeInputs, { ui, existing: isEdit ? entity.attributes : {} }),
  ]);
}

function hasFormAttributesField(systemConfig) {
  return flattenFormFields(systemConfig?.character_form?.fields).some((f) => f.kind === 'attributes');
}

function PCStats({ ui, entity, isEdit }) {
  const systemConfig = ui.state.settings?.systemConfig;
  const hasCustomFields = (systemConfig?.character_form?.fields?.length ?? 0) > 0;
  const showMissingAttrs = hasCustomFields && !hasFormAttributesField(systemConfig) && (systemConfig?.attributes?.length ?? 0) > 0;
  // A ruleset that titles its own sections should not sit inside a "Stats" fieldset.
  const ownSections = systemConfig?.character_form?.fields?.some((f) => f?.kind === 'section');
  return h(ownSections ? 'div' : Section, ownSections ? null : { title: 'Stats' }, [
    ...renderFormFields(ui, entity, isEdit),
    !hasCustomFields && h(CommonBottomFields, { ui, entity, isEdit }),
    showMissingAttrs && h('div', { style: 'display:contents' }, [
      h('div', { class: 'section-header' }, 'Attributes'),
      h(AttributeInputs, { ui, existing: isEdit ? entity.attributes : {} }),
    ]),
    h(SpellcastingFields, { ui, entity, isPC: true, isEdit }),
  ]);
}

// The library opens inside this dialog; the form stays mounted and hidden
// so anything typed survives "Back to the form".
function InlineLibrary({ ui, isPC, onBack, onInserted }) {
  return h('div', { class: 'entity-library-inline', 'data-snapshot-skip': true }, [
    h('button', { type: 'button', class: 'dbt dbt--sm entity-library-inline__back', 'data-back-to-form': true, onClick: onBack },
      'Back to the form'),
    h(LibraryBrowser, {
      ui,
      sources: librarySources(ui),
      initialKind: isPC ? LIBRARY_KIND.CHARACTER : LIBRARY_KIND.NPC,
      initialSource: isPC ? null : 'templates',
      initialSystem: null,
      onInserted,
    }),
  ]);
}

function EntityFormModal({ ui, initialType, entityId, onClose }) {
  const [entityType, setEntityType] = useState(initialType || ENTITY_TYPES.PC);
  const [browsing, setBrowsing] = useState(false);
  const isEdit = !!entityId;
  const isPC = entityType === ENTITY_TYPES.PC;
  const entity = isEdit ? (isPC ? ui.state.characters.get(entityId) : ui.state.npcs.get(entityId)) : null;
  const noun = isPC ? 'character' : 'NPC';

  if (isEdit && !entity) {
    return h(Modal, {
      id: 'entity-form-modal',
      title: isPC ? 'Character not found' : 'NPC/Monster not found',
      maxWidth: '420px',
      onClose,
    }, [
      h('p', null, `This ${noun} is no longer available. It may have been deleted.`),
      h(FormFooter, { submitLabel: 'Close', submitId: 'entity-submit-btn', onCancel: onClose }),
    ]);
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    const container = e.currentTarget.closest('.modal-overlay');
    try {
      let ok;
      if (isPC) {
        ok = isEdit ? await ui.updateCharacter(container, entityId) : await ui.createCharacter(container);
      } else {
        ok = isEdit ? await ui.updateNPC(container, entityId) : await ui.createNPC(container);
      }
      if (ok !== false) onClose();
    } catch (err) { showErrorNotification(new VTTError(ErrorType.UNKNOWN, err.message, err)); }
  };

  return h(Modal, {
    id: 'entity-form-modal',
    title: isEdit ? `Edit ${isPC ? 'character' : 'NPC/Monster'}` : 'Add character or NPC',
    maxWidth: '650px',
    autoFocusSelector: '#entity-name',
    guardUnsaved: true,
    onClose,
  }, [
    browsing && h(InlineLibrary, { ui, isPC, onBack: () => setBrowsing(false), onInserted: onClose }),
    h('form', { id: 'entity-form', 'data-entity-type': entityType, onSubmit, hidden: browsing }, [
      !isEdit && h('div', { class: 'form-group', style: 'display:flex;justify-content:flex-end;margin-bottom:var(--space-md);' },
        h('button', {
          type: 'button',
          class: 'dbt dbt--sm',
          'data-load-from-library': entityType,
          onClick: () => setBrowsing(true),
        }, 'Load from library'),
      ),
      !isEdit && h(TypeSelector, { isPC, onChange: setEntityType }),
      h(Section, { title: 'Basics' }, [
        h(Field, { id: 'entity-name', label: isPC ? 'Character name' : 'NPC/Monster name', required: true },
          (attrs) => h('input', {
            type: 'text', ...attrs,
            placeholder: isPC ? 'e.g., Aria Blackwood' : 'e.g., Orc War Boss',
            value: isEdit ? (entity?.name ?? '') : '',
          })),
        h(PortraitField, { initial: isEdit ? entity?.image_url : '' }),
        !isPC && h(NPCFields, { ui, entity, isPC, isEdit }),
        !isPC && h(HiddenFromPlayers, { entity, isEdit }),
      ]),
      isPC
        ? h(PCStats, { ui, entity, isEdit })
        : h(Section, { title: 'Stats' }, h(CommonBottomFields, { ui, entity, isEdit, npc: true })),
      !isPC && ui.state.settings.systemConfig?.npc && h(Section, { title: 'Monster details', advanced: true },
        h(NPCMonsterDetails, { ui, entity, isPC, isEdit })),
      h(Section, { title: 'Actions' }, h(NPCActions, { ui, entity, isEdit })),
      h(FormFooter, { submitLabel: `${isEdit ? 'Save' : 'Add'} ${noun}`, submitId: 'entity-submit-btn', onCancel: onClose }),
    ]),
  ]);
}

/** @param {any} ui @param {string} [entityType] @param {string | null} [entityId] */
export function showEntityForm(ui, entityType = ENTITY_TYPES.PC, entityId = null) {
  // openModal enforces one live modal per overlay id, so a stale
  // entity-form left by a render that errored mid-way is torn down
  // through its own disposer rather than yanked out of the DOM.
  openModal((close) => h(EntityFormModal, { ui, initialType: entityType, entityId, onClose: close }));
}
