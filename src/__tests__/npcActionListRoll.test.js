import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { ActionList } from '../ui/character-sheet-sections/actions.js';
import { rollNPCAction } from '../ui/dice-helpers.js';

const npc = {
  id: 'npc-1',
  name: 'Dragon',
  actions: [{ name: 'Bite', description: 'Chomp.' }],
  legendary_actions: [{ name: 'Tail Swipe', description: 'Swish.' }],
};

function makeUi() {
  return {
    state: { npcs: new Map([['npc-1', npc]]), tokens: new Map() },
    rollNPCAction: vi.fn(),
    _showAttackModal: vi.fn(),
    _log: vi.fn(),
    chat: { announceMessage: vi.fn(async () => {}) },
  };
}

describe('NPC action lists roll their own entries', () => {
  it('a legendary card passes its field to rollNPCAction', () => {
    const ui = makeUi();
    const { getByText } = render(h(ActionList, {
      ui, character: npc, config: { field: 'legendary_actions', title: 'Legendary actions' },
    }));
    fireEvent.click(getByText('Tail Swipe'));
    expect(ui.rollNPCAction).toHaveBeenCalledWith('npc-1', 0, 'legendary_actions');
  });

  it('rollNPCAction announces the entry from the named list', () => {
    const ui = makeUi();
    rollNPCAction(ui, 'npc-1', 0, 'legendary_actions');
    expect(ui.chat.announceMessage).toHaveBeenCalledWith('Dragon uses Tail Swipe: Swish.');
  });

  it('rollNPCAction reads actions when no list is named', () => {
    const ui = makeUi();
    rollNPCAction(ui, 'npc-1', 0);
    expect(ui.chat.announceMessage).toHaveBeenCalledWith('Dragon uses Bite: Chomp.');
  });
});
