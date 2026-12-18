/** Number fields a ruleset adds to its character form are saved, for characters and for creatures. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { showEntityForm } from '../ui/EntityForm.jsx';
import { createCharacter, createNPC, updateCharacter, updateNPC } from '../ui/entity/forms.js';
import { collectAttributeValues } from '../ui/sheet-renderers.js';
import { closeAllOpenModals } from '../ui/modal-host.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));

function makeUi(system, entity) {
  const saved = [];
  const save = vi.fn(async (_id, next) => { saved.push(next); });
  const only = (type) => new Map(entity?.type === type ? [[entity.id, entity]] : []);
  const ui = /** @type {any} */ ({
    saved, _toast: vi.fn(), render: vi.fn(), _collectSpellSlots: () => ({}), widgetManager: { userId: '@gm:m' },
    state: {
      isGM: () => true, settings: { systemConfig: ruleset(system) }, characters: only('pc'), npcs: only('npc'),
      updateCharacter: save, updateNPC: save,
    },
  });
  ui._collectAttributeValues = (modal) => collectAttributeValues(ui, modal);
  for (const [name, fn] of Object.entries({ createCharacter, createNPC, updateCharacter, updateNPC })) ui[name] = (...args) => fn(ui, ...args);
  return ui;
}

const input = (id) => /** @type {HTMLInputElement} */ (document.getElementById(id));
async function submit() {
  fireEvent.submit(document.getElementById('entity-form'));
  await new Promise((r) => setTimeout(r, 10));
}

afterEach(() => closeAllOpenModals());

describe.each(['pc', 'npc'])('a new %s', (type) => {
  it('starts from the defaults and keeps what was typed', async () => {
    const ui = makeUi('savage-worlds');
    showEntityForm(ui, type);
    input('entity-name').value = 'Tull';
    expect(input('entity-parry').value).toBe('5');
    input('entity-toughness').value = '7';
    /** @type {HTMLInputElement} */ (document.querySelector('.action-name')).value = 'Cutlass';
    /** @type {HTMLInputElement} */ (document.querySelector('.action-attack-die')).value = '8';
    await submit();
    expect(ui.saved[0]).toMatchObject({ parry: 5, toughness: 7, wounds_max: 3 });
    expect(ui.saved[0].actions[0]).toMatchObject({ name: 'Cutlass', attack_die: 8 });
  });
});

it('editing a character keeps fields its form does not show', async () => {
  const ui = makeUi('pbta', { id: 'c', type: 'pc', name: 'Hanne', notes: 'Owes Mara', bonds: ['Mara'], attributes: { cool: 1 } });
  showEntityForm(ui, 'pc', 'c');
  expect(document.querySelector('.action-attack-die')).toBeNull();
  await submit();
  expect(ui.saved[0]).toMatchObject({ notes: 'Owes Mara', bonds: ['Mara'] });
});
