/**
 * Items tab component and rendering.
 */

import { h } from 'preact';
import { useRef, useLayoutEffect } from 'preact/hooks';
import * as v from 'valibot';
import { FormReader, applyFieldErrors } from '../utils/forms.js';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { reqText, optInt, optFloat } from '../utils/form-schemas.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { saveChildEntity, confirmDeleteChildEntity } from './child-entity-crud.js';
import { allocateEntityId } from '../utils/stable-id.js';
import { Section } from './form-kit/Section.jsx';
import { Field } from './form-kit/Field.jsx';
import { FormFooter } from './form-kit/FormFooter.jsx';
import { ChipList } from './form-kit/ChipList.jsx';
import { IconField } from './entity-form/IconField.jsx';
import { getItemFormConfig } from './entity-form/system-fields.js';

export function showEditItemForm(ui, itemId) {
  ui.showItemForm(itemId);
}

// Types that surface the "Weapon Properties" block in the Add/Edit
// Item form. Empty / unset type is treated as weapon-shaped so a user
const WEAPON_SHAPED_TYPES = new Set(['', 'weapon', 'melee', 'ranged', 'firearm']);
function isWeaponShaped(type) {
  return WEAPON_SHAPED_TYPES.has(String(type ?? '').trim().toLowerCase());
}

const textInput = (defaultValue, placeholder = '') => (attrs) =>
  h('input', { type: 'text', ...attrs, placeholder, defaultValue });
const numberInput = (defaultValue, extra = {}) => (attrs) =>
  h('input', { type: 'number', ...attrs, ...extra, defaultValue });

function ItemForm({ ui, itemId, onClose }) {
  const isEdit = itemId !== null;
  const item = isEdit ? ui.state.items.get(itemId) : null;
  const formRef = useRef(null);
  const { showRarity, showWeight, showCost, costLabel, showWeaponStats, showHealing } = getItemFormConfig(
    ui.state?.settings?.systemConfig,
  );

  // CSS hides `.weapon-properties` unless the modal body is marked
  // weapon-shaped. The marker follows the type input as the user types.
  useLayoutEffect(() => {
    if (!showWeaponStats) return undefined;
    const form = formRef.current;
    const modalBody = form?.closest('.modal-body');
    if (!modalBody) return undefined;
    const setWeaponShape = (type) => {
      if (isWeaponShaped(type)) modalBody.setAttribute('data-weapon-shaped', '');
      else modalBody.removeAttribute('data-weapon-shaped');
    };
    setWeaponShape(isEdit ? item.type : '');
    const typeInput = form.querySelector('#item-type');
    const onTypeInput = () => setWeaponShape(typeInput.value);
    typeInput?.addEventListener('input', onTypeInput);
    return () => typeInput?.removeEventListener('input', onTypeInput);
  }, [showWeaponStats]);

  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const ok = isEdit ? await ui.updateItem(form, itemId) : await ui.createItem(form);
    if (ok !== false) onClose();
  };

  /** @type {(key: string, fallback?: any) => any} */
  const value = (key, fallback = '') => (isEdit && item[key] != null ? item[key] : fallback);
  const rarity = isEdit ? item.rarity : 'common';

  return h('form', { id: 'item-form', ref: formRef, onSubmit }, [
    h(Section, { title: 'Basics' }, [
      h(Field, { id: 'item-name', label: 'Name', required: true }, textInput(value('name'), 'e.g., Longsword')),
      h(IconField, { prefix: 'item', initial: value('image_url') }),
      h('div', { class: 'form-row' }, [
        h(Field, { id: 'item-type', label: 'Type' }, textInput(value('type'), 'e.g., Weapon')),
        h(Field, { id: 'item-quantity', label: 'Quantity' }, numberInput(value('quantity', 1), { min: '1' })),
        showRarity && h(Field, { id: 'item-rarity', label: 'Rarity' }, (attrs) =>
          h('select', { ...attrs, class: 'form-select', defaultValue: rarity }, RARITIES.map(([key, label]) =>
            h('option', { value: key }, label)))),
      ]),
      h(Field, { id: 'item-description', label: 'Description' }, (attrs) =>
        h('textarea', { ...attrs, class: 'form-textarea', defaultValue: value('description') })),
      showHealing && h(Field, { id: 'item-healing', label: 'Healing when used', help: 'Dice, e.g. 2d4+2. Use then heals who carries it.' }, textInput(value('healing'))),
      h('div', { class: 'form-group' },
        h('label', { class: 'form-check-row' }, [
          h('input', { type: 'checkbox', id: 'item-equipped', defaultChecked: isEdit && !!item.equipped }),
          'Equipped',
        ])),
    ]),
    (showWeight || showCost) && h(Section, { title: 'Weight and cost', advanced: true }, h('div', { class: 'form-row' }, [
      showWeight && h(Field, { id: 'item-weight', label: 'Weight (lb)', help: 'Per unit.' },
        numberInput(value('weight'), { min: '0', step: '0.5' })),
      showCost && h(Field, { id: 'item-cost', label: costLabel, help: 'Per unit.' },
        numberInput(value('cost_gp'), { min: '0' })),
    ])),
    showWeaponStats && h('div', { class: 'weapon-properties' }, h(Section, { title: 'Weapon details', advanced: true }, [
      h('div', { class: 'form-row' }, [
        h(Field, { id: 'item-attack', label: 'Attack bonus' }, numberInput(value('attack_bonus') || '')),
        h(Field, { id: 'item-damage', label: 'Damage', help: 'Dice, e.g. 1d8+3.' }, textInput(value('damage'))),
        h(Field, { id: 'item-damage-type', label: 'Damage type' }, textInput(value('damage_type'), 'e.g., slashing')),
      ]),
      h(ChipList, { id: 'item-properties', label: 'Properties', initial: value('properties'), help: 'Press Enter after each one.' }),
    ])),
    h(FormFooter, { submitLabel: isEdit ? 'Save item' : 'Add item', onCancel: onClose }),
  ]);
}

const RARITIES = [
  ['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'],
  ['very rare', 'Very rare'], ['legendary', 'Legendary'],
];

export function showItemForm(ui, itemId = null) {
  const isEdit = itemId !== null;
  openModal((close) =>
    h(Modal, {
      id: 'item-form-modal',
      title: isEdit ? 'Edit item' : 'Add item',
      maxWidth: '500px',
      autoFocusSelector: '#item-name',
      guardUnsaved: true,
      onClose: close,
    }, h(ItemForm, { ui, itemId, onClose: close })),
  );
}

// Exported so tests can pin the schema. Item forms are read by
// FormReader, which uses `type: 'bool'` to read `checkbox.checked`
// (without it the field is read as text and the syncer drops the
// event with "Item equipped must be boolean").
export function getItemFormSchema() {
  const fields = {
    name:         { id: 'item-name' },
    type:         'item-type',
    quantity:     { id: 'item-quantity', type: 'int' },
    rarity:       'item-rarity',
    description:  'item-description',
    attack_bonus: { id: 'item-attack', type: 'int' },
    damage:       'item-damage',
    damage_type:  'item-damage-type',
    healing:      'item-healing',
    properties:   'item-properties',
    equipped:     { id: 'item-equipped', type: 'bool' },
    weight:       { id: 'item-weight', type: 'float' },
    cost_gp:      { id: 'item-cost', type: 'float' },
    image_url:    { id: 'item-image-url' },
  };
  const schema = v.object({
    name:     reqText('Item name'),
    quantity: optInt('Quantity', 0),
    weight:   optFloat('Weight', 0),
    cost_gp:  optFloat('Cost', 0),
  });
  return { fields, schema };
}

export async function createItem(ui, modal) {
  const character = ui.state.getCurrentCharacter();
  const isGM = typeof ui.state?.isGM === 'function' ? ui.state.isGM() : false;
  if (!character && !isGM) { ui._toast('No character selected', 'info'); return false; }

  const { fields, schema } = getItemFormSchema();
  const { values: item, errors } = new FormReader(modal).validate(fields, schema);
  if (Object.keys(errors).length) {
    applyFieldErrors(modal, errors, fields);
    return false;
  }
  if (item.healing) item.consumable = true;
  const itemId = await allocateEntityId('itm', ui.state.items);
  const parentUpdate = character
    ? {
        charId: ui.state.getCurrentCharacterId(),
        updated: { ...character, inventory_ids: [...(character.inventory_ids ?? []), itemId] },
      }
    : null;

  const ok = await saveChildEntity(ui, {
    eventType: EVENT_TYPES.ITEM,
    id: itemId, entity: item, noun: 'item', verb: 'create',
    parentUpdate,
  });
  if (ok) ui._toast?.(character ? `${character.name} now carries ${item.name}.` : `${item.name} added.`, 'success');
  return ok;
}

export async function updateItem(ui, modal, itemId) {
  const existing = ui.state.items.get(itemId);
  if (!existing) return false;
  const { fields, schema } = getItemFormSchema();
  const { values, errors } = new FormReader(modal).validate(fields, schema);
  if (Object.keys(errors).length) {
    applyFieldErrors(modal, errors, fields);
    return false;
  }
  const item = { ...existing, ...values, ...(values.healing && { consumable: true }) };
  await saveChildEntity(ui, {
    eventType: EVENT_TYPES.ITEM,
    id: itemId, entity: item, noun: 'item', verb: 'update',
  });
  return true;
}

export async function deleteItem(ui, itemId) {
  const item = ui.state.items.get(itemId);
  confirmDeleteChildEntity(ui, {
    eventType: EVENT_TYPES.ITEM,
    id: itemId, noun: 'item', entityName: item?.name,
    parentLinkField: 'inventory_ids',
  });
}

export async function toggleEquipItem(ui, itemId) {
  const item = ui.state.items.get(itemId);
  if (!item || !ui.state.canEditEntity(ui.state.getCurrentCharacter())) return;
  const updated = { ...item, equipped: !item.equipped };
  await saveChildEntity(ui, {
    eventType: EVENT_TYPES.ITEM,
    id: itemId, entity: updated, noun: 'item', verb: 'save',
  });
}
