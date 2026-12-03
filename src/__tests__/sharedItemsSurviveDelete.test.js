/**
 * An item belongs to one character's inventory. Markdown import does not
 * reuse an item another character holds, and deleting a character leaves
 * alone any item another character still lists.
 */
import { describe, it, expect, vi } from 'vitest';

const confirmed = vi.hoisted(() => ({ run: null }));
vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirm: (message, onConfirm) => { confirmed.run = onConfirm; },
}));

import { deleteCharacter } from '../ui/entity/deletion.js';
import { importCharacterFromMarkdown } from '../ui/markdown-parsers.js';

describe('deleting a character', () => {
  it('keeps items another character still holds', async () => {
    const characters = new Map([
      ['c1', { id: 'c1', name: 'Aria', inventory_ids: ['shared', 'own'], spell_ids: [] }],
      ['c2', { id: 'c2', name: 'Borin', inventory_ids: ['shared'] }],
    ]);
    const removeItem = vi.fn(async () => {});
    const ui = {
      state: {
        characters,
        items: new Map([['shared', { id: 'shared' }], ['own', { id: 'own' }]]),
        tokens: new Map(),
        initiative: { order: [] },
        removeCharacter: vi.fn(async (id) => characters.delete(id)),
        removeItem,
        removeSpell: vi.fn(async () => {}),
      },
    };
    deleteCharacter(ui, 'c1');
    await confirmed.run();
    expect(removeItem.mock.calls.map(([id]) => id)).toEqual(['own']);
  });
});

describe('markdown import', () => {
  it('creates its own item when the matching one belongs to another character', async () => {
    const items = new Map([['held', { id: 'held', name: 'Longsword', damage: '1d8', weight: 3 }]]);
    const ui = {
      widgetManager: { userId: '@me:m' },
      _getSystemAttrs: () => [],
      state: {
        items,
        characters: new Map([['c2', { id: 'c2', inventory_ids: ['held'] }]]),
        updateItem: vi.fn(async (id, item) => items.set(id, item)),
        updateCharacter: vi.fn(),
      },
    };
    const md = `## Aria\n\n### Inventory\n\n#### Longsword\n\n*qty: 1 · weight: 3*\n\n- **Damage:** 1d8\n`;
    await importCharacterFromMarkdown(ui, md);
    const inventory = ui.state.updateCharacter.mock.calls[0][1].inventory_ids;
    expect(inventory).toHaveLength(1);
    expect(inventory[0]).not.toBe('held');
  });
});
