/**
 * Unified library template flows:
 * - CharacterSheet drops the duplicate "Save as template" button and keeps Library.
 * - EntityForm create mode offers "Load from library" (PC and NPC), showing the library inside the form dialog.
 * - LibraryManager.renameEntry preserves an entry's ruleset tag (`system`).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, h } from 'preact';
import { fireEvent, waitFor } from '@testing-library/preact';
import { CharacterSheet } from '../ui/CharacterSheet.jsx';
import { showEntityForm } from '../ui/EntityForm.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { LibraryManager } from '../library/LibraryManager.js';
import { EVENT_TYPES, ENTITY_TYPES } from '../utils/constants.js';
import {
  selectedCharacterIdSignal, selectedNPCIdSignal, selectedTokenSignal,
} from '../state/ui-signals.js';
import {
  charactersSignal, npcsSignal, tokensSignal, settingsSignal, itemsSignal, spellsSignal,
} from '../state/signals.js';

function makeUi({ appClient = true } = {}) {
  const aria = { id: 'chr-aria', name: 'Aria Blackwood', type: 'pc', attributes: {} };
  const characters = new Map([['chr-aria', aria]]);
  const npcs = new Map();
  const tokens = new Map();
  const systemConfig = {
    character_sheet: { sections: [] },
    npc_sheet: { sections: [] },
    attributes: [],
  };
  charactersSignal.value = characters;
  npcsSignal.value = npcs;
  tokensSignal.value = tokens;
  settingsSignal.value = { system: 'dnd5e', systemConfig };
  itemsSignal.value = new Map();
  spellsSignal.value = new Map();

  return {
    state: {
      characters, npcs, tokens,
      items: new Map(), spells: new Map(),
      settings: { system: 'dnd5e', systemConfig },
      initiative: { active: false, order: [] },
      isGM: () => true,
      isPrepPhase: () => true,
      canEditEntity: () => true,
      hasTokenForSheet: () => false,
      getCurrentCharacter: () => characters.get(selectedCharacterIdSignal.value) ?? null,
      getCurrentNPC: () => null,
      get selectedCharacterId() { return selectedCharacterIdSignal.value; },
      set selectedCharacterId(v) { selectedCharacterIdSignal.value = v; },
      get selectedNPCId() { return selectedNPCIdSignal.value; },
      set selectedNPCId(v) { selectedNPCIdSignal.value = v; },
      get selectedToken() { return selectedTokenSignal.value; },
      set selectedToken(v) { selectedTokenSignal.value = v; },
    },
    widgetManager: {
      isAppClient: appClient,
      userId: '@me:hs',
      getMatrixClient: () => (appClient ? { getJoinedRooms: async () => [], getRoomState: async () => [] } : null),
    },
    showEditCharacterForm: vi.fn(),
    placeSheetOnMap: vi.fn(),
    clearSelectedCharacter: vi.fn(),
    _calcModifier: (v) => Math.floor((Number(v) - 10) / 2),
  };
}

beforeEach(() => {
  selectedCharacterIdSignal.value = 'chr-aria';
  selectedNPCIdSignal.value = null;
  selectedTokenSignal.value = null;
  document.body.innerHTML = '';
});

afterEach(() => {
  closeAllOpenModals();
  document.body.innerHTML = '';
});

describe('CharacterSheet template unification', () => {
  it('removes the duplicate Save as template button and keeps SaveToLibraryButton', () => {
    const ui = makeUi();
    const host = document.createElement('div');
    document.body.appendChild(host);
    render(h(CharacterSheet, { ui }), host);
    expect(host.querySelector('[aria-label="Save as template"]')).toBeNull();
    const btns = [...host.querySelectorAll('button')];
    expect(btns.some((b) => /library/i.test(b.textContent || b.getAttribute('aria-label') || ''))).toBe(true);
  });
});

describe('EntityForm library loading', () => {
  it('offers Load from library in PC create mode and opens library filtered to characters', async () => {
    const ui = makeUi();
    showEntityForm(ui, ENTITY_TYPES.PC);
    const modal = document.querySelector('#entity-form-modal');
    expect(modal.querySelector('#template-select')).toBeNull();
    const btn = modal.querySelector('[data-load-from-library]');
    expect(btn).not.toBeNull();

    fireEvent.click(btn);
    await waitFor(() => expect(modal.querySelector('#library-kind')).not.toBeNull());
    expect(document.querySelector('#library-modal')).toBeNull();
    expect(modal.querySelector('#library-kind').value).toBe('character');
    expect(modal.querySelector('#entity-form').hidden).toBe(true);

    fireEvent.click(modal.querySelector('[data-back-to-form]'));
    expect(modal.querySelector('#library-kind')).toBeNull();
    expect(modal.querySelector('#entity-form').hidden).toBe(false);
  });

  it('offers Load from library in NPC create mode and opens library filtered to NPCs', async () => {
    const ui = makeUi();
    showEntityForm(ui, ENTITY_TYPES.NPC);
    const modal = document.querySelector('#entity-form-modal');
    const btn = modal.querySelector('[data-load-from-library]');
    expect(btn).not.toBeNull();

    fireEvent.click(btn);
    await waitFor(() => expect(modal.querySelector('#library-kind')).not.toBeNull());
    expect(document.querySelector('#library-modal')).toBeNull();
    expect(modal.querySelector('#library-kind').value).toBe('npc');
  });

  it('hides Load from library when editing an existing entity', () => {
    const ui = makeUi();
    showEntityForm(ui, ENTITY_TYPES.PC, 'chr-aria');
    const modal = document.querySelector('#entity-form-modal');
    expect(modal.querySelector('[data-load-from-library]')).toBeNull();
  });
});

describe('LibraryManager.renameEntry', () => {
  it('preserves the ruleset system tag on rename', async () => {
    const sent = [];
    const client = {
      getJoinedRooms: vi.fn(async () => ['!lib:hs']),
      getStateEventContent: vi.fn(async () => ({ vtt_version: 1 })),
      getRoomState: vi.fn(async () => [
        { type: EVENT_TYPES.LIBRARY_MARKER, state_key: '', content: { vtt_version: 1 } },
        {
          type: EVENT_TYPES.LIBRARY_ENTRY,
          state_key: 'lib-1',
          content: { vtt_version: 1, kind: 'npc', name: 'Goblin', system: 'dnd5e', updated_at: 1, data: { hp: 7 } },
        },
      ]),
      sendVTTEvent: vi.fn(async (_roomId, _type, key, content) => { sent.push({ key, content }); }),
    };
    const mgr = new LibraryManager(client);
    await mgr.renameEntry('lib-1', 'Hobgoblin');
    expect(sent[0].content).toMatchObject({ kind: 'npc', name: 'Hobgoblin', system: 'dnd5e' });
  });
});
