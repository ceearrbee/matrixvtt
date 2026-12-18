/**
 * `selectCharacterById` / `selectNPCById` accept `{ switchTab: false }`
 * to select the entity without yanking the user away from the current
 * tab. Used by the GM Items "on <name>" badge.
 */
import { describe, it, expect, vi } from 'vitest';
import { selectCharacterById, selectNPCById } from '../ui/entity/selection.js';

function makeUi() {
  const characters = new Map([['chr-1', { id: 'chr-1', name: 'Aria' }]]);
  const npcs = new Map([['npc-1', { id: 'npc-1', name: 'Goblin' }]]);
  return {
    state: {
      characters, npcs,
      tokens: new Map(),
      selectedCharacterId: null,
      selectedNPCId: null,
      selectedToken: null,
    },
    mapRenderer: null,
    switchTab: vi.fn(),
  };
}

describe('select{Character,NPC}ById - opt-out tab switch', () => {
  it('switches tab by default (back-compat)', () => {
    const ui = makeUi();
    selectCharacterById(ui, 'chr-1');
    expect(ui.switchTab).toHaveBeenCalled();
    expect(ui.state.selectedCharacterId).toBe('chr-1');
  });

  it('skips the tab switch when { switchTab: false } is passed (character)', () => {
    const ui = makeUi();
    selectCharacterById(ui, 'chr-1', { switchTab: false });
    expect(ui.switchTab).not.toHaveBeenCalled();
    expect(ui.state.selectedCharacterId).toBe('chr-1');
  });

  it('skips the tab switch when { switchTab: false } is passed (NPC)', () => {
    const ui = makeUi();
    selectNPCById(ui, 'npc-1', { switchTab: false });
    expect(ui.switchTab).not.toHaveBeenCalled();
    expect(ui.state.selectedNPCId).toBe('npc-1');
  });
});

describe('a pick without a token replaces an older selection', () => {
  it('a creature clears the selected token and the character', () => {
    const ui = makeUi();
    ui.state.selectedToken = 'tok-1';
    ui.state.selectedCharacterId = 'chr-1';
    selectNPCById(ui, 'npc-1');
    expect(ui.state.selectedNPCId).toBe('npc-1');
    expect(ui.state.selectedToken).toBeNull();
    expect(ui.state.selectedCharacterId).toBeNull();
  });

  it('a character clears the selected token and the creature', () => {
    const ui = makeUi();
    ui.state.selectedToken = 'tok-1';
    ui.state.selectedNPCId = 'npc-1';
    selectCharacterById(ui, 'chr-1');
    expect(ui.state.selectedCharacterId).toBe('chr-1');
    expect(ui.state.selectedToken).toBeNull();
    expect(ui.state.selectedNPCId).toBeNull();
  });

  it('a creature with a token selects that token', () => {
    const ui = makeUi();
    ui.state.tokens.set('tok-g', { sheet_id: 'npc-1' });
    ui.mapRenderer = { setSelectedToken: vi.fn() };
    selectNPCById(ui, 'npc-1');
    expect(ui.mapRenderer.setSelectedToken).toHaveBeenCalledWith('tok-g');
    expect(ui.state.selectedToken).toBe('tok-g');
  });
});
