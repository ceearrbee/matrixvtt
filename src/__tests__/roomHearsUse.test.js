/** Spells, potions and rests are told to the room, and a saved roll waits for its button. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { castSpell, consumeItem } from '../ui/preview/preview-modals.js';
import { ExtraRolls } from '../ui/composer/dice-controls.jsx';
import { diceMacrosSignal } from '../state/ui-signals.js';

afterEach(() => { cleanup(); diceMacrosSignal.value = []; });

const makeUi = (characters = []) => ({
  state: {
    spells: new Map([['s', { id: 's', name: 'Shield', level: 1 }]]),
    items: new Map([['i', { id: 'i', name: 'Healing Potion', quantity: 3 }]]),
    characters: new Map(characters.map((c) => [c.id, c])),
    updateCharacter: vi.fn(), updateItem: vi.fn(), settings: {}, getCurrentCharacter: () => null,
  },
  _log: vi.fn(), _toast: vi.fn(), chat: { announceMessage: vi.fn() },
});
const ARIA = { id: 'c', name: 'Aria <b>', inventory_ids: ['i'], spell_slots: { 1: { total: 2, used: 0 } } };

describe('what the room hears', () => {
  it('names who drinks a potion and how many are left', async () => {
    const ui = makeUi([ARIA]);
    await consumeItem(ui, 'i');
    expect(ui.chat.announceMessage).toHaveBeenCalledWith('Aria <b> uses **Healing Potion**, 2 left');
    expect(ui._log.mock.calls[0][1]).toBe('Aria &lt;b&gt; uses <b>Healing Potion</b>, 2 left');
  });

  it('keeps an item that no character carries with the person who used it', async () => {
    const ui = makeUi();
    await consumeItem(ui, 'i');
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
    expect(ui._log).toHaveBeenCalled();
  });

  it('names the slot of a spell, and a card that had sunk', async () => {
    const ui = makeUi([ARIA]);
    await castSpell(ui, 's', 'c', { note: 'played anyway' });
    expect(ui.chat.announceMessage).toHaveBeenCalledExactlyOnceWith('Aria <b> casts **Shield** (level 1 slot), played anyway');
  });
});

describe('a saved roll', () => {
  it('is rolled by the button, not by choosing it', () => {
    diceMacrosSignal.value = ['2d6'];
    const ui = { state: {}, rollMacro: vi.fn() };
    const { container, getByRole } = render(h(() => h('div', null, ExtraRolls({ ui })), null));
    const roll = getByRole('button', { name: 'Roll the chosen macro' });
    expect(roll.disabled).toBe(true);
    fireEvent.change(container.querySelector('#dice-macros-select'), { target: { value: '2d6' } });
    expect(ui.rollMacro).not.toHaveBeenCalled();
    fireEvent.click(roll);
    expect(ui.rollMacro).toHaveBeenCalledWith('2d6');
  });
});
