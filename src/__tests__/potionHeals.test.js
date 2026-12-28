/** A used item with a `healing` formula rolls it and heals who carries it. Without one it is only counted. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { consumeItem } from '../ui/preview/preview-modals.js';
import { createItem, showItemForm } from '../ui/items-tab.js';
import { transformMagicItem } from '../../scripts/srd5e-transform.mjs';
import srd from '../content/compendium/dnd5e/items.json';
import dnd5e from '../content/rulesets/dnd5e.json';
import fate from '../content/rulesets/fate.json';

const POTION = { id: 'i', name: 'Healing Potion', quantity: 3, consumable: true, healing: '2d4+2' };

function makeUi({ item = POTION, token, mayWrite = true, hp = 5, updateToken } = {}) {
  const aria = { id: 'c', name: 'Aria', inventory_ids: ['i'], hp_current: hp, hp_max: 10 };
  const state = {
    items: new Map([['i', item]]), characters: new Map([['c', aria]]), npcs: new Map(),
    tokens: new Map(token ? [['t', { id: 't', name: 'Aria', sheet_id: 'c', hp_current: hp, hp_max: 10 }]] : []),
    settings: { systemConfig: dnd5e }, widgetManager: { userId: '@me:s' },
    canMoveToken: () => mayWrite,
    sendRoomEvent: vi.fn(async () => {}),
    updateItem: vi.fn(async (id, next) => { state.items.set(id, next); }),
    updateCharacter: vi.fn(async (id, next) => { state.characters.set(id, next); }),
    updateToken: updateToken ?? vi.fn(async (id, next) => { state.tokens.set(id, next); }),
  };
  return {
    state, _log: vi.fn(), _toast: vi.fn(), chat: { announceMessage: vi.fn() },
    diceRoller: { roll: vi.fn((formula) => ({ formula, rolls: [1, 2], modifier: 2, result: 5 })) },
  };
}

const srdItems = srd.entries;

describe('using a potion', () => {
  it('heals the token of who drinks it, and their sheet, up to the maximum', async () => {
    const ui = makeUi({ token: true, hp: 7 });
    await consumeItem(ui, 'i');
    expect(ui.diceRoller.roll).toHaveBeenCalledWith('2d4+2');
    expect(ui.state.tokens.get('t').hp_current).toBe(10);
    expect(ui.state.characters.get('c').hp_current).toBe(10);
    expect(ui.state.items.get('i').quantity).toBe(2);
  });

  it('heals the sheet when no token stands on a map', async () => {
    const ui = makeUi();
    await consumeItem(ui, 'i');
    expect(ui.state.characters.get('c').hp_current).toBe(10);
    expect(ui.state.items.get('i').quantity).toBe(2);
  });

  it('keeps the potion when the token cannot be written now, and rolls nothing', async () => {
    const ui = makeUi({ token: true, mayWrite: false });
    await consumeItem(ui, 'i');
    expect(ui.diceRoller.roll).not.toHaveBeenCalled();
    expect(ui.state.items.get('i').quantity).toBe(3);
    expect(ui._toast).toHaveBeenCalled();
  });

  it('keeps the potion when the healing fails to save', async () => {
    const ui = makeUi({ token: true, updateToken: vi.fn().mockRejectedValue(new Error('429')) });
    await consumeItem(ui, 'i');
    expect(ui.state.items.get('i').quantity).toBe(3);
  });

  it('only counts an item without a formula', async () => {
    const ui = makeUi({ token: true, item: { ...POTION, healing: undefined } });
    await consumeItem(ui, 'i');
    expect(ui.diceRoller.roll).not.toHaveBeenCalled();
    expect(ui.state.items.get('i').quantity).toBe(2);
  });
});

describe('where the formula comes from', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('the SRD potions of healing carry their dice and can be used', () => {
    const healing = Object.fromEntries(srdItems.filter((i) => i.healing).map((i) => [i.name, i.healing]));
    expect(healing).toEqual({
      'Potion of Healing': '2d4+2', 'Potion of Greater Healing': '4d4+4',
      'Potion of Superior Healing': '8d4+8', 'Potion of Supreme Healing': '10d4+20',
    });
    expect(srdItems.filter((i) => i.healing).every((i) => i.consumable)).toBe(true);
  });

  it('the SRD build reads the dice from the text', () => {
    const raw = { index: 'p', name: 'P', desc: ['Potion, common', 'You regain 2d4 + 2 hit points when you drink this potion.'] };
    expect(transformMagicItem(raw)).toMatchObject({ healing: '2d4+2', consumable: true });
    expect(transformMagicItem({ ...raw, desc: ['Ring', 'You regain 1d6 hit points every 10 minutes.'] })).not.toHaveProperty('healing');
  });

  const formUi = (systemConfig) => ({
    state: {
      items: new Map(), characters: new Map(), settings: { systemConfig }, isGM: () => true,
      getCurrentCharacter: () => null, getCurrentCharacterId: () => null, canEditEntity: () => true,
      sendStateEvent: vi.fn(async () => {}), updateItem: vi.fn(async () => {}),
    },
    _toast: vi.fn(),
  });

  it('the item form has the field where hit points and used items exist, and a typed formula makes the item usable', async () => {
    showItemForm(formUi(fate));
    expect(document.querySelector('#item-healing')).toBeNull();
    document.body.innerHTML = '';
    const ui = formUi(dnd5e);
    showItemForm(ui);
    const form = document.querySelector('#item-form');
    form.querySelector('#item-name').value = 'Tonic';
    form.querySelector('#item-healing').value = '1d8';
    await createItem(ui, form);
    const saved = [...ui.state.updateItem.mock.calls, ...ui.state.sendStateEvent.mock.calls].flat().find((x) => x?.name === 'Tonic');
    expect(saved).toMatchObject({ healing: '1d8', consumable: true });
  });
});
