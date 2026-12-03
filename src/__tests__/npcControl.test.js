/**
 * GM assigns / releases control of an NPC to a player. Sets the
 * `controlled_by` field so the controlling player sees the creature in
 * their Party roster (summons / familiars / henchmen).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { assignNPCController, releaseNPCController } from '../ui/entity/ownership.js';
import { canMoveToken } from '../state/reader.js';

function mkUi({ isGM = true } = {}) {
  const npc = { id: 'npc-fam', name: 'Familiar', type: 'npc', hp_max: 5, hp_current: 5 };
  return {
    state: {
      isGM: () => isGM,
      npcs: new Map([['npc-fam', npc]]),
      updateNPC: vi.fn(async () => {}),
      tokens: new Map([
        ['tok-1', { id: 'tok-1', type: 'npc', sheet_id: 'npc-fam', owner_user_id: null }],
        ['tok-2', { id: 'tok-2', type: 'npc', sheet_id: 'npc-fam', owner_user_id: '@old:s' }],
        ['tok-3', { id: 'tok-3', type: 'npc', sheet_id: 'npc-other', owner_user_id: '@old:s' }],
        ['tok-4', { id: 'tok-4', type: 'pc', sheet_id: 'npc-fam', owner_user_id: '@pc:s' }],
      ]),
      updateToken: vi.fn(async () => {}),
    },
    _toast: vi.fn(),
  };
}

describe('assignNPCController', () => {
  let ui;
  beforeEach(() => { ui = mkUi(); });

  it('sets controlled_by to the target user', async () => {
    await assignNPCController(ui, 'npc-fam', '@player:s');
    expect(ui.state.updateNPC).toHaveBeenCalledWith('npc-fam',
      expect.objectContaining({ id: 'npc-fam', controlled_by: '@player:s' }));
  });

  it('gives the new controller ownership of every token placed from that NPC', async () => {
    await assignNPCController(ui, 'npc-fam', '@player:s');
    expect(ui.state.updateToken).toHaveBeenCalledTimes(2);
    expect(ui.state.updateToken).toHaveBeenCalledWith('tok-1',
      expect.objectContaining({ id: 'tok-1', owner_user_id: '@player:s' }));
    expect(ui.state.updateToken).toHaveBeenCalledWith('tok-2',
      expect.objectContaining({ id: 'tok-2', owner_user_id: '@player:s' }));
  });

  it('leaves other NPCs tokens and PC tokens alone', async () => {
    await assignNPCController(ui, 'npc-fam', '@player:s');
    const touched = ui.state.updateToken.mock.calls.map(([id]) => id);
    expect(touched).not.toContain('tok-3');
    expect(touched).not.toContain('tok-4');
  });

  it('lets the new controller move the token (canMoveToken reads owner_user_id)', async () => {
    const sm = {
      tokens: ui.state.tokens,
      widgetManager: { userId: '@player:s' },
      isGM: () => false,
      powerLevels: null,
    };
    ui.state.updateToken = vi.fn(async (id, t) => { sm.tokens.set(id, t); });
    expect(canMoveToken(sm, 'tok-1')).toBe(false);
    await assignNPCController(ui, 'npc-fam', '@player:s');
    expect(canMoveToken(sm, 'tok-1')).toBe(true);
  });

  it('is a no-op for non-GMs (only the GM assigns control)', async () => {
    ui = mkUi({ isGM: false });
    await assignNPCController(ui, 'npc-fam', '@player:s');
    expect(ui.state.updateNPC).not.toHaveBeenCalled();
    expect(ui.state.updateToken).not.toHaveBeenCalled();
  });

  it('toasts when a token ownership write fails and still updates the rest', async () => {
    ui.state.updateToken.mockRejectedValueOnce(new Error('denied'));
    await assignNPCController(ui, 'npc-fam', '@player:s');
    expect(ui.state.updateToken).toHaveBeenCalledTimes(2);
    expect(ui._toast).toHaveBeenCalledWith('Sync failed for 1 tokens', 'warn');
  });

  it('no-ops on an unknown npc id', async () => {
    await assignNPCController(ui, 'nope', '@player:s');
    expect(ui.state.updateNPC).not.toHaveBeenCalled();
  });
});

describe('releaseNPCController', () => {
  it('clears controlled_by to null', async () => {
    const ui = mkUi();
    ui.state.npcs.get('npc-fam').controlled_by = '@player:s';
    await releaseNPCController(ui, 'npc-fam');
    expect(ui.state.updateNPC).toHaveBeenCalledWith('npc-fam',
      expect.objectContaining({ controlled_by: null }));
  });

  it('clears owner_user_id on the NPC tokens', async () => {
    const ui = mkUi();
    await releaseNPCController(ui, 'npc-fam');
    expect(ui.state.updateToken).toHaveBeenCalledTimes(2);
    expect(ui.state.updateToken).toHaveBeenCalledWith('tok-2',
      expect.objectContaining({ owner_user_id: null }));
  });
});
