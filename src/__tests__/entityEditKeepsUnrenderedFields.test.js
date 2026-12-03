/**
 * Saving the Edit form keeps every field the form did not render: a FATE
 * character's approaches and skill ratings, and an SRD monster's
 * Multiattack, survive an edit that only touched the name.
 */
import { describe, it, expect } from 'vitest';
import { updateCharacter, updateNPC } from '../ui/entity/forms.js';
import { collectAttributeValues } from '../ui/sheet-renderers.js';

function modalWith(html) {
  const modal = document.createElement('div');
  modal.innerHTML = html;
  document.body.appendChild(modal);
  return modal;
}

function makeUi({ characters = new Map(), npcs = new Map() } = {}) {
  const calls = [];
  const ui = {
    calls,
    state: {
      settings: {},
      characters,
      npcs,
      async updateCharacter(id, content) { calls.push({ id, content }); },
      async updateNPC(id, content) { calls.push({ id, content }); },
    },
    _collectSpellSlots: () => ({}),
    widgetManager: { userId: '@u:s' },
  };
  ui._collectAttributeValues = (modal) => collectAttributeValues(ui, modal);
  return ui;
}

describe('updateCharacter keeps fields the form did not render', () => {
  const fateCharacter = {
    id: 'chr_1', name: 'Zird', type: 'pc', level: 1,
    attributes: { careful: 2, clever: 3 },
    skills: { lore: 4, will: 2 },
  };

  it('keeps attributes and skills when the form has no inputs for them', async () => {
    const ui = makeUi({ characters: new Map([['chr_1', fateCharacter]]) });
    const modal = modalWith(`
      <input type="text" id="entity-name" value="Zird the Arcane">
      <input type="number" id="entity-level" value="1">
      <input type="number" id="entity-hp-max" value="10">
    `);
    expect(await updateCharacter(ui, modal, 'chr_1')).toBe(true);
    const saved = ui.calls[0].content;
    expect(saved.name).toBe('Zird the Arcane');
    expect(saved.attributes).toEqual({ careful: 2, clever: 3 });
    expect(saved.skills).toEqual({ lore: 4, will: 2 });
  });

  it('overwrites only the attributes the form rendered', async () => {
    const ui = makeUi({ characters: new Map([['chr_1', fateCharacter]]) });
    const modal = modalWith(`
      <input type="text" id="entity-name" value="Zird">
      <input type="number" id="entity-level" value="1">
      <input type="number" id="entity-hp-max" value="10">
      <input type="number" class="entity-attr" data-attr-key="clever" value="1">
    `);
    await updateCharacter(ui, modal, 'chr_1');
    expect(ui.calls[0].content.attributes).toEqual({ careful: 2, clever: 1 });
  });
});

describe('updateNPC keeps fields the form did not render', () => {
  it('keeps multiattack when the form has no multiattack input', async () => {
    const ogre = {
      id: 'npc_1', name: 'Ogre', type: 'npc', hp_max: 59, hp_current: 59,
      multiattack: 'The ogre makes two attacks.', senses: 'darkvision 60 ft.',
    };
    const ui = makeUi({ npcs: new Map([['npc_1', ogre]]) });
    const modal = modalWith(`
      <input type="text" id="entity-name" value="Big Ogre">
      <input type="number" id="entity-hp-max" value="59">
      <input type="text" id="npc-senses" value="darkvision 60 ft.">
    `);
    expect(await updateNPC(ui, modal, 'npc_1')).toBe(true);
    const saved = ui.calls[0].content;
    expect(saved.name).toBe('Big Ogre');
    expect(saved.multiattack).toBe('The ogre makes two attacks.');
  });
});
