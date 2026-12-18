import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { adjustTokenHP, adjustHP, setHP, applyRest } from '../ui/gm/entity-ops.js';
import { healAll } from '../ui/gm/bulk-ops.js';
import { applyDamageToTokens, applyHealing } from '../map/actions/combat.js';
import { updateToken } from '../ui/tokens-panel.js';
import { showTokenFormModal } from '../ui/TokenFormModal.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import dnd5e from '../content/rulesets/dnd5e.json';

vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirmAsync: vi.fn((_msg, onConfirm) => onConfirm()),
}));

function makeSyncedState({
  char = { id: 'c1', name: 'Aria', hp_current: 20, hp_max: 30, spell_slots: {} },
  npc = { id: 'n1', name: 'Goblin', hp_current: 8, hp_max: 10 },
  pcToken = { id: 't-pc', name: 'Aria', type: 'pc', sheet_id: 'c1', hp_current: 20, hp_max: 30, col: 0, row: 0, size: 1, color: '#44f', disposition: 'friendly', conditions: [] },
  npcToken = { id: 't-npc', name: 'Goblin', type: 'npc', sheet_id: 'n1', hp_current: 8, hp_max: 10, col: 1, row: 1, size: 1, color: '#f44', disposition: 'hostile', conditions: [] },
} = {}) {
  const tokens = new Map([[pcToken.id, pcToken], [npcToken.id, npcToken]]);
  const characters = new Map([[char.id, char]]);
  const npcs = new Map([[npc.id, npc]]);
  const state = {
    isGM: () => true,
    canEditEntity: () => true,
    getCurrentCharacterId: () => char.id,
    getCurrentCharacter: () => characters.get(char.id),
    tokens,
    characters,
    npcs,
    settings: { systemConfig: dnd5e },
    initiative: {
      active: true,
      round: 1,
      current_index: 0,
      order: [
        { id: 'e1', token_id: pcToken.id, character_id: char.id, name: 'Aria', hp_current: 20, hp_max: 30 },
        { id: 'e2', token_id: npcToken.id, character_id: npc.id, name: 'Goblin', hp_current: 8, hp_max: 10 },
      ],
    },
    updateCharacter: vi.fn(async (id, v) => { characters.set(id, v); }),
    updateNPC: vi.fn(async (id, v) => { npcs.set(id, v); }),
    updateToken: vi.fn(async (id, v) => { tokens.set(id, v); }),
    updateInitiative: vi.fn(async (init) => { state.initiative = init; }),
    updateEntityDebounced: vi.fn((type, id, v) => {
      if (type === 'com.vtt.character') characters.set(id, v);
      else if (type === 'com.vtt.npc') npcs.set(id, v);
      else if (type === 'com.vtt.token') tokens.set(id, v);
    }),
    debouncedSend: vi.fn((type, _key, v) => {
      if (type === 'com.vtt.initiative') state.initiative = v;
    }),
    sendRoomEvent: vi.fn().mockResolvedValue(undefined),
    sendStateEvent: vi.fn().mockResolvedValue(undefined),
    widgetManager: { userId: '@gm:m', sendRoomEvent: vi.fn().mockResolvedValue(undefined) },
  };
  return state;
}

function makeUi(state) {
  return {
    state,
    _toast: vi.fn(),
    _log: vi.fn(),
    updateMapPanel: vi.fn(),
    updateToken: (id, data) => updateToken({ state, _toast: vi.fn(), updateMapPanel: vi.fn() }, id, data),
  };
}

describe('Item 3E: HP synchronized across token, sheet, and initiative', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { closeAllOpenModals(); });

  it('adjustTokenHP and adjustHP sync sheet, bound token, and active initiative entry', async () => {
    const state = makeSyncedState();
    const ui = makeUi(state);

    await adjustTokenHP(ui, 't-pc', -5);
    expect(state.characters.get('c1').hp_current).toBe(15);
    expect(state.tokens.get('t-pc').hp_current).toBe(15);
    expect(state.initiative.order[0].hp_current).toBe(15);

    await adjustHP(ui, 'n1', -3, 'npc');
    expect(state.npcs.get('n1').hp_current).toBe(5);
    expect(state.tokens.get('t-npc').hp_current).toBe(5);
    expect(state.initiative.order[1].hp_current).toBe(5);
  });

  it('setHP syncs sheet, bound token, and active initiative entry; applyRest syncs after the fight', async () => {
    const state = makeSyncedState();
    const ui = makeUi(state);

    setHP(ui, 'c1', 12, 'character');
    expect(state.characters.get('c1').hp_current).toBe(12);
    expect(state.tokens.get('t-pc').hp_current).toBe(12);
    expect(state.initiative.order[0].hp_current).toBe(12);

    state.initiative = { ...state.initiative, active: false };
    await applyRest(ui);
    expect(state.characters.get('c1').hp_current).toBe(30);
    expect(state.tokens.get('t-pc').hp_current).toBe(30);
  });

  it('applyDamageToTokens and applyHealing sync token, linked sheet, and active initiative entry', async () => {
    const state = makeSyncedState();
    const mr = { state };

    await applyDamageToTokens(mr, ['t-pc', 't-npc'], 4);
    expect(state.tokens.get('t-pc').hp_current).toBe(16);
    expect(state.characters.get('c1').hp_current).toBe(16);
    expect(state.initiative.order[0].hp_current).toBe(16);
    expect(state.tokens.get('t-npc').hp_current).toBe(4);
    expect(state.npcs.get('n1').hp_current).toBe(4);
    expect(state.initiative.order[1].hp_current).toBe(4);

    await applyHealing(mr, 't-pc', 3);
    expect(state.tokens.get('t-pc').hp_current).toBe(19);
    expect(state.characters.get('c1').hp_current).toBe(19);
    expect(state.initiative.order[0].hp_current).toBe(19);
  });

  it('healAll syncs tokens, initiative entries, and linked sheets', async () => {
    const state = makeSyncedState({
      char: { id: 'c1', name: 'Aria', hp_current: 5, hp_max: 30, spell_slots: {} },
      pcToken: { id: 't-pc', name: 'Aria', type: 'pc', sheet_id: 'c1', hp_current: 5, hp_max: 30, col: 0, row: 0, size: 1, color: '#44f', disposition: 'friendly', conditions: [] },
      npc: { id: 'n1', name: 'Goblin', hp_current: 2, hp_max: 10 },
      npcToken: { id: 't-npc', name: 'Goblin', type: 'npc', sheet_id: 'n1', hp_current: 2, hp_max: 10, col: 1, row: 1, size: 1, color: '#f44', disposition: 'hostile', conditions: [] },
    });
    const ui = makeUi(state);

    await healAll(ui);
    await vi.waitFor(() => {
      expect(state.characters.get('c1').hp_current).toBe(30);
      expect(state.npcs.get('n1').hp_current).toBe(10);
    });
    expect(state.tokens.get('t-pc').hp_current).toBe(30);
    expect(state.initiative.order[0].hp_current).toBe(30);
    expect(state.tokens.get('t-npc').hp_current).toBe(10);
    expect(state.initiative.order[1].hp_current).toBe(10);
  });

  it('TokenFormModal HP save syncs token, linked sheet, and active initiative entry', async () => {
    const state = makeSyncedState();
    const ui = makeUi(state);

    showTokenFormModal(ui, 't-pc');
    const hpInput = /** @type {HTMLInputElement} */ (document.querySelector('#token-hp-current'));
    const maxInput = /** @type {HTMLInputElement} */ (document.querySelector('#token-hp-max'));
    hpInput.value = '11';
    maxInput.value = '35';

    fireEvent.submit(document.querySelector('#token-form'));
    await vi.waitFor(() => expect(state.initiative.order[0].hp_current).toBe(11));

    expect(state.tokens.get('t-pc').hp_current).toBe(11);
    expect(state.tokens.get('t-pc').hp_max).toBe(35);
    expect(state.characters.get('c1').hp_current).toBe(11);
    expect(state.characters.get('c1').hp_max).toBe(35);
    expect(state.initiative.order[0].hp_current).toBe(11);
    expect(state.initiative.order[0].hp_max).toBe(35);
  });
});
