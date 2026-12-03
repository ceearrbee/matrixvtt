/**
 * Item and spell forms on the shared kit: common fields first, rarely
 * used ones in collapsed sections, help as visible text, item properties
 * edited as a chip list that still saves the comma text.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/preact';
import { showItemForm, getItemFormSchema } from '../ui/items-tab.js';
import { showSpellForm } from '../ui/spells-tab.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { FormReader } from '../utils/forms.js';

function makeUi(items = new Map(), spells = new Map()) {
  return /** @type {any} */ ({
    state: { items, spells, settings: { systemConfig: null } },
    createItem: vi.fn(), updateItem: vi.fn(), createSpell: vi.fn(), updateSpell: vi.fn(),
    _toast: vi.fn(),
  });
}

const legends = (form) => [...document.querySelectorAll(`${form} legend.form-section__title`)].map((l) => l.textContent);
const summaries = (form) => [...document.querySelectorAll(`${form} details.form-section--advanced > summary`)].map((s) => s.textContent);

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => closeAllOpenModals());

describe('item form on the kit', () => {
  it('puts the common fields first and the rest in collapsed sections', () => {
    showItemForm(makeUi());
    expect(legends('#item-form')).toEqual(['Basics']);
    expect(summaries('#item-form')).toEqual(['Weight and cost', 'Weapon details']);
  });

  it('has no tooltip help and uses the kit footer', () => {
    showItemForm(makeUi());
    expect(document.querySelectorAll('#item-form [title]')).toHaveLength(0);
    const labels = [...document.querySelectorAll('#item-form .form-footer button')].map((b) => b.textContent);
    expect(labels).toEqual(['Cancel', 'Add item']);
  });

  it('shows stored properties as chips and saves them as comma text', () => {
    const items = new Map([['i1', { name: 'Rapier', type: 'weapon', properties: 'Finesse, Light' }]]);
    showItemForm(makeUi(items), 'i1');
    const chips = [...document.querySelectorAll('#item-form .chip-list__chip')].map((c) => c.firstChild.textContent);
    expect(chips).toEqual(['Finesse', 'Light']);

    const entry = screen.getByLabelText('Properties');
    fireEvent.input(entry, { target: { value: 'Versatile' } });
    fireEvent.keyDown(entry, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Finesse' }));

    const { fields } = getItemFormSchema();
    const values = new FormReader(document.querySelector('#item-form')).collect(fields);
    expect(values.properties).toBe('Light, Versatile');
  });

  it('keeps equipped visible for every item type', () => {
    const items = new Map([['i2', { name: 'Shield', type: 'armor', equipped: true }]]);
    showItemForm(makeUi(items), 'i2');
    const box = document.querySelector('#item-equipped');
    expect(box.closest('.weapon-properties')).toBe(null);
    expect(box.checked).toBe(true);
  });
});

describe('spell form on the kit', () => {
  it('groups fields and collapses the rarely used ones', () => {
    showSpellForm(makeUi());
    expect(legends('#spell-form')).toEqual(['Basics', 'Casting']);
    expect(summaries('#spell-form')).toEqual(['Damage and save', 'At higher levels and source']);
  });

  it('has no tooltip help and uses the kit footer', () => {
    showSpellForm(makeUi());
    expect(document.querySelectorAll('#spell-form [title]')).toHaveLength(0);
    const labels = [...document.querySelectorAll('#spell-form .form-footer button')].map((b) => b.textContent);
    expect(labels).toEqual(['Cancel', 'Add spell']);
  });
});
