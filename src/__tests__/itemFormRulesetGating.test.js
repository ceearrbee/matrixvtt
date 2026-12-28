import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { showItemForm, createItem } from '../ui/items-tab.js';
import dnd5e from '../content/rulesets/dnd5e.json';
import fate from '../content/rulesets/fate.json';
import risus from '../content/rulesets/risus.json';

function makeUi(systemConfig, { isGM = true, character = null } = {}) {
  return {
    state: {
      items: new Map(),
      characters: new Map(),
      settings: { systemConfig },
      isGM: () => isGM,
      getCurrentCharacter: () => character,
      getCurrentCharacterId: () => character?.id ?? null,
      canEditEntity: () => true,
      updateItem: vi.fn().mockResolvedValue(),
      updateCharacter: vi.fn().mockResolvedValue(),
    },
    createItem: () => {},
    updateItem: () => {},
    _toast: vi.fn(),
  };
}

describe('item form ruleset gating', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => {
    document.querySelectorAll('.modal-overlay').forEach((el) => el.remove());
  });

  it('shows rarity, weight, Cost (gp), and weapon properties for dnd5e', () => {
    showItemForm(makeUi(dnd5e));
    expect(document.querySelector('#item-rarity')).not.toBeNull();
    expect(document.querySelector('#item-weight')).not.toBeNull();
    expect(document.querySelector('#item-cost')).not.toBeNull();
    expect(document.querySelector('label[for="item-cost"]').textContent).toBe('Cost (gp)');
    expect(document.querySelector('.weapon-properties')).not.toBeNull();
  });

  it('hides D&D cost, weight, rarity, and weapon fields for narrative rulesets while keeping basic fields', () => {
    for (const ruleset of [fate, risus]) {
      document.body.innerHTML = '';
      showItemForm(makeUi(ruleset));
      expect(document.querySelector('#item-name')).not.toBeNull();
      expect(document.querySelector('#item-type')).not.toBeNull();
      expect(document.querySelector('#item-quantity')).not.toBeNull();
      expect(document.querySelector('#item-description')).not.toBeNull();
      expect(document.querySelector('#item-rarity')).toBeNull();
      expect(document.querySelector('#item-weight')).toBeNull();
      expect(document.querySelector('#item-cost')).toBeNull();
      expect(document.querySelector('.weapon-properties')).toBeNull();
    }
  });

  it('uses custom currency unit from systemConfig.currency', () => {
    showItemForm(makeUi({ currency: { unit: 'cr' } }));
    expect(document.querySelector('#item-cost')).not.toBeNull();
    expect(document.querySelector('label[for="item-cost"]').textContent).toBe('Cost (cr)');
  });
});

describe('createItem GM stash flow', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => { document.body.innerHTML = ''; });

  function makeModal(name = 'Healing Potion') {
    const modal = document.createElement('div');
    modal.innerHTML = `
      <input type="text" id="item-name" value="${name}">
      <input type="text" id="item-type" value="consumable">
      <input type="number" id="item-quantity" value="2">
      <textarea id="item-description">Restores health</textarea>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  it('allows GM to create a stash item directly when no character is selected', async () => {
    const ui = makeUi(fate, { isGM: true, character: null });
    const ok = await createItem(ui, makeModal());
    expect(ok).toBe(true);
    expect(ui.state.updateItem).toHaveBeenCalledTimes(1);
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith('Healing Potion added.', 'success');
    expect(ui.state.updateItem.mock.calls[0][1]).toMatchObject({
      name: 'Healing Potion',
      type: 'consumable',
      quantity: 2,
      description: 'Restores health',
    });
  });

  it('rejects non-GM item creation when no character is selected', async () => {
    const ui = makeUi(fate, { isGM: false, character: null });
    const ok = await createItem(ui, makeModal());
    expect(ok).toBe(false);
    expect(ui.state.updateItem).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith('No character selected', 'info');
  });
});
