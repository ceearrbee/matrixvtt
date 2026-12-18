/**
 * Two players confirm the same prepared character. The one who confirms
 * second must not overwrite the first, and is told someone else took it.
 */
import { describe, it, expect, vi } from 'vitest';
import { claimCharacter } from '../ui/entity/ownership.js';

const asked = [];
vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirm: (_message, onConfirm) => { asked.push(onConfirm); },
}));

function makeUi() {
  const character = { name: 'Aria', claimed_by_user_id: null, player_user_id: null };
  const state = {
    characters: new Map([['c1', character]]),
    tokens: new Map(),
    selectedCharacterId: null,
    updateCharacter: vi.fn(async (id, c) => { state.characters.set(id, c); }),
    updateToken: vi.fn(),
  };
  return { state, widgetManager: { userId: '@me:m' }, _toast: vi.fn(), _syncDisplayName: vi.fn() };
}

describe('claiming a character', () => {
  it('claims it when nobody took it while the dialog was open', async () => {
    const ui = makeUi();
    await claimCharacter(ui, 'c1');
    await asked.pop()();
    expect(ui.state.characters.get('c1').claimed_by_user_id).toBe('@me:m');
    expect(ui.state.selectedCharacterId).toBe('c1');
    expect(ui._toast).not.toHaveBeenCalled();
  });

  it('writes nothing and says so when someone claimed it while the dialog was open', async () => {
    const ui = makeUi();
    await claimCharacter(ui, 'c1');
    ui.state.characters.set('c1', { ...ui.state.characters.get('c1'), claimed_by_user_id: '@other:m' });
    await asked.pop()();
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
    expect(ui.state.selectedCharacterId).toBeNull();
    expect(ui._toast).toHaveBeenCalledWith('Aria was just taken by someone else.', 'warn');
  });
});
