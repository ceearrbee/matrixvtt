import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { unclaimCharacter, assignCharacterOwner } from '../ui/entity/ownership.js';
import { createCharacter } from '../ui/entity/forms.js';
import { importCharacterFromMarkdown } from '../ui/markdown-parsers.js';
import { CharacterSheet } from '../ui/CharacterSheet.jsx';

vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirm: (_msg, onConfirm) => onConfirm(),
  confirmAsync: (_msg, onConfirm) => onConfirm(),
  confirmTyped: (_msg, _phrase, onConfirm) => onConfirm(),
}));

function makeOwnershipUi({ isGM = true, userId = '@gm:s', charOverrides = {}, tokens = [] } = {}) {
  const character = {
    id: 'chr-1',
    type: 'pc',
    name: 'Aria',
    player_user_id: '@alice:s',
    claimed_by_user_id: '@alice:s',
    ...charOverrides,
  };
  const characters = new Map([['chr-1', character]]);
  const tokenMap = new Map(tokens.map(([id, t]) => [id, { ...t }]));
  return {
    state: {
      isGM: () => isGM,
      canEditEntity: () => isGM || character.player_user_id === userId || character.claimed_by_user_id === userId,
      getCurrentCharacter: () => character,
      hasTokenForSheet: () => false,
      characters,
      tokens: tokenMap,
      items: new Map(),
      spells: new Map(),
      settings: { systemConfig: { attributes: [] } },
      roomMembers: [
        { userId: '@alice:s', displayname: 'Alice' },
        { userId: '@bob:s', displayname: 'Bob' },
      ],
      updateCharacter: vi.fn(async (id, c) => { characters.set(id, c); }),
      updateToken: vi.fn(async (id, t) => { tokenMap.set(id, t); }),
    },
    widgetManager: { userId },
    _toast: vi.fn(),
    assignCharacterOwner: vi.fn(),
    claimCharacter: vi.fn(),
    unclaimCharacter: vi.fn(),
  };
}

function makePcModal(name = 'Aldric') {
  const modal = document.createElement('div');
  modal.innerHTML = `
    <input type="text" id="entity-name" value="${name}">
    <input type="text" id="entity-species" value="Human">
    <input type="text" id="entity-class-level" value="Fighter 1">
    <input type="number" id="entity-hp-max" value="12">
    <input type="number" id="entity-ac" value="16">
    <input type="number" id="entity-speed" value="30">
    <textarea id="entity-notes"></textarea>
    <input type="text" id="entity-spellcasting-ability" value="">
  `;
  document.body.appendChild(modal);
  return modal;
}

describe('unclaimCharacter clears both ownership fields', () => {
  it('clears player_user_id and claimed_by_user_id and syncs token owner_user_id to null', async () => {
    const ui = makeOwnershipUi({
      isGM: true,
      tokens: [['tok-1', { sheet_id: 'chr-1', type: 'pc', owner_user_id: '@alice:s' }]],
    });
    await unclaimCharacter(ui, 'chr-1');
    const updated = ui.state.characters.get('chr-1');
    expect(updated.claimed_by_user_id).toBeNull();
    expect(updated.player_user_id).toBeNull();
    expect(ui.state.tokens.get('tok-1').owner_user_id).toBeNull();
  });

  it('allows a player who owns via player_user_id to release their character', async () => {
    const ui = makeOwnershipUi({
      isGM: false,
      userId: '@alice:s',
      charOverrides: { player_user_id: '@alice:s', claimed_by_user_id: null },
    });
    await unclaimCharacter(ui, 'chr-1');
    const updated = ui.state.characters.get('chr-1');
    expect(updated.player_user_id).toBeNull();
    expect(updated.claimed_by_user_id).toBeNull();
  });
});

describe('GM-created and GM-imported PCs start unassigned', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('createCharacter leaves player_user_id null when GM creates a PC', async () => {
    const calls = [];
    const ui = /** @type {any} */ ({
      state: {
        isGM: () => true,
        characters: new Map(),
        settings: { systemConfig: {} },
        updateCharacter: async (id, c) => { calls.push(c); },
      },
      _collectAttributeValues: () => ({}),
      _collectSpellSlots: () => ({}),
      _toast: vi.fn(),
      widgetManager: { userId: '@gm:s' },
    });
    const ok = await createCharacter(ui, makePcModal('NPC-like PC'));
    expect(ok).toBe(true);
    expect(calls[0].player_user_id).toBeNull();
  });

  it('createCharacter assigns player_user_id to the player when a non-GM creates a PC', async () => {
    const calls = [];
    const ui = /** @type {any} */ ({
      state: {
        isGM: () => false,
        characters: new Map(),
        settings: { systemConfig: {} },
        updateCharacter: async (id, c) => { calls.push(c); },
      },
      _collectAttributeValues: () => ({}),
      _collectSpellSlots: () => ({}),
      _toast: vi.fn(),
      widgetManager: { userId: '@alice:s' },
    });
    const ok = await createCharacter(ui, makePcModal('Alice PC'));
    expect(ok).toBe(true);
    expect(calls[0].player_user_id).toBe('@alice:s');
  });

  it('importCharacterFromMarkdown leaves player_user_id null when GM imports a PC', async () => {
    const saved = [];
    const ui = /** @type {any} */ ({
      widgetManager: { userId: '@gm:s' },
      _getSystemAttrs: () => [],
      state: {
        isGM: () => true,
        characters: new Map(),
        items: new Map(),
        updateCharacter: async (_id, c) => { saved.push(c); },
      },
    });
    await importCharacterFromMarkdown(ui, '## Imported Hero\n\n**Fighter 2** · **Elf**\n');
    expect(saved[0].player_user_id).toBeNull();
  });
});

describe('assignCharacterOwner and CharacterSheet picker', () => {
  afterEach(() => { cleanup(); });

  it('sets player_user_id, clears claimed_by_user_id, and syncs tokens (GM only)', async () => {
    const ui = makeOwnershipUi({
      isGM: true,
      charOverrides: { player_user_id: null, claimed_by_user_id: '@alice:s' },
      tokens: [['tok-1', { sheet_id: 'chr-1', type: 'pc', owner_user_id: '@alice:s' }]],
    });
    await assignCharacterOwner(ui, 'chr-1', '@bob:s');
    const updated = ui.state.characters.get('chr-1');
    expect(updated.player_user_id).toBe('@bob:s');
    expect(updated.claimed_by_user_id).toBeNull();
    expect(ui.state.tokens.get('tok-1').owner_user_id).toBe('@bob:s');
  });

  it('no-ops assignCharacterOwner for non-GMs', async () => {
    const ui = makeOwnershipUi({ isGM: false, userId: '@alice:s' });
    await assignCharacterOwner(ui, 'chr-1', '@bob:s');
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
  });

  it('renders Assign to player select for GMs in Prep and calls ui.assignCharacterOwner', () => {
    const ui = makeOwnershipUi({ isGM: true, charOverrides: { player_user_id: null, claimed_by_user_id: null } });
    const { container } = render(h(CharacterSheet, { ui }));
    const select = container.querySelector('[data-pc-owner="chr-1"]');
    expect(select).not.toBeNull();
    fireEvent.change(select, { target: { value: '@bob:s' } });
    expect(ui.assignCharacterOwner).toHaveBeenCalledWith('chr-1', '@bob:s');
  });

  it('hides Assign to player select from non-GM players', () => {
    const ui = makeOwnershipUi({ isGM: false, userId: '@alice:s' });
    const { container } = render(h(CharacterSheet, { ui }));
    expect(container.querySelector('[data-pc-owner]')).toBeNull();
  });
});
