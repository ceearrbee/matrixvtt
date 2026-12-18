/**
 * resolveAttack - d20 vs AC attack automation
 *
 * resolveAttack() rolls 1d20 + attack_bonus, compares to target AC,
 * doubles damage dice on a crit, fumbles on a natural 1.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resolveAttack } from '../ui/attack-modal.js';
import { rollVisibilitySignal } from '../state/ui-signals.js';

function makeUi(attackerTokenId, targetTokenId, { attackerAC = 15, targetAC = 14 } = {}) {
  const attacker = { name: 'Fighter', ac: attackerAC, conditions: [] };
  const target   = { name: 'Goblin',  ac: targetAC,   conditions: [] };
  const tokens = new Map([
    [attackerTokenId, attacker],
    [targetTokenId,   target],
  ]);
  return {
    state: {
      tokens,
      settings: { systemConfig: { combat: { critThreshold: 20, fumbleThreshold: 1, defenseKey: 'ac' }, rolls: {} } },
      isGM: () => true,
    },
    diceRoller: {
      roll: vi.fn(),
    },
    mapRenderer: { applyDamage: vi.fn().mockResolvedValue({}) },
    toggleCombatAction: vi.fn().mockResolvedValue({}),
    _toast: vi.fn(),
    _log: vi.fn(),
    chat: { _send: vi.fn().mockResolvedValue({}) },
  };
}

describe('resolveAttack without a defense number', () => {
  it('reports both rolls and leaves the verdict to the group', async () => {
    const ui = makeUi('a', 't', { targetAC: 5 });
    ui.state.settings.systemConfig = { combat: { defenseKey: null }, rolls: { attack: '3d6' } };
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [1, 5, 6], result: 12 }).mockReturnValueOnce({ rolls: [4], result: 4 });
    const container = document.createElement('div');
    await resolveAttack(ui, 'a', 't', { name: 'Club', damage: '1d6', damage_type: 'crushing' }, container);
    expect(container.textContent.replace(/\s+/g, ' ').trim()).toMatch(/^Rolled 12 Damage on a hit: 4 crushing Apply 4 damage to /);
    const [text, extra] = ui.chat._send.mock.calls[0];
    expect(text).toMatch(/with Club, rolls \*\*12\*\*\. Damage on a hit: \*\*4\*\* crushing\.$/);
    expect(text).not.toMatch(/hits|misses/);
    const action = Object.values(extra)[0];
    expect(action).not.toHaveProperty('outcome', expect.anything());
    expect(action.effect).toBe('4 damage on a hit');
  });

  it('names the result band when the game has bands', async () => {
    const outcomes = [{ key: 'full', label: 'Full hit', min: 10 }, { key: 'partial', label: 'Partial hit', min: 7 }, { key: 'miss', label: 'Miss' }];
    const rolled = async (rolls, result) => {
      const ui = makeUi('a', 't');
      ui.state.settings.systemConfig = { combat: { defenseKey: null }, rolls: { attack: '2d6' }, dice: { outcomes } };
      ui.diceRoller.roll.mockReturnValueOnce({ rolls, result });
      const container = document.createElement('div');
      await resolveAttack(ui, 'a', 't', { name: 'Club' }, container);
      return { text: container.textContent.trim(), sent: ui.chat._send.mock.calls[0][0] };
    };
    expect((await rolled([5, 5], 10)).text).toBe('Rolled 10, Full hit');
    expect((await rolled([4, 4], 8)).sent).toMatch(/rolls \*\*8\*\*, partial hit\./);
    expect((await rolled([1, 2], 3)).text).toBe('Rolled 3, Miss');
  });

  it('shows only the roll for an attack with no damage dice', async () => {
    const ui = makeUi('a', 't', { targetAC: 5 });
    ui.state.settings.systemConfig = { combat: { defenseKey: null }, rolls: { attack: '{bonus}d10>=8' } };
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [8, 2], result: 1 });
    const container = document.createElement('div');
    await resolveAttack(ui, 'a', 't', { name: 'Wrestle', attack_bonus: 2 }, container);
    expect(ui.diceRoller.roll.mock.calls).toEqual([['2d10>=8']]);
    expect(container.textContent.trim()).toBe('Rolled 1');
  });
});

describe('a damage roll below zero', () => {
  it('counts as 0 when the attack has a defense number', async () => {
    const ui = makeUi('a', 't', { targetAC: 5 });
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [15], result: 17 }).mockReturnValueOnce({ rolls: [1], result: -2 });
    const container = document.createElement('div');
    await resolveAttack(ui, 'a', 't', { name: 'Dagger', attack_bonus: 2, damage: '1d4-3' }, container);
    expect(container.querySelector('#apply-damage-btn').dataset.damage).toBe('0');
    expect(ui.chat._send.mock.calls[0][0]).toContain('for **0** damage');
  });

  it('counts as 0 when the game has no defense number', async () => {
    const ui = makeUi('a', 't');
    ui.state.settings.systemConfig = { combat: { defenseKey: null }, rolls: { attack: '3d6' } };
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [1, 5, 6], result: 12 }).mockReturnValueOnce({ rolls: [1], result: -1 });
    const container = document.createElement('div');
    await resolveAttack(ui, 'a', 't', { name: 'Club', damage: '1d4-3' }, container);
    expect(container.querySelector('#apply-damage-btn').dataset.damage).toBe('0');
  });
});

describe('resolveAttack', () => {
  const ATK = 'atk1';
  const TGT = 'tgt1';

  afterEach(() => { vi.restoreAllMocks(); });

  it('shows a hit result when roll + bonus >= target AC', async () => {
    const ui = makeUi(ATK, TGT, { targetAC: 14 });
    // Roll 12, bonus +5 → total 17 ≥ AC 14
    ui.diceRoller.roll
      .mockReturnValueOnce({ rolls: [12], result: 17, modifier: 5 }) // attack
      .mockReturnValueOnce({ rolls: [6],  result: 8,  modifier: 2 }); // damage
    const container = document.createElement('div');
    await resolveAttack(ui, ATK, TGT, { name: 'Sword', attack_bonus: 5, damage: '1d6+2', damage_type: 'slashing' }, container);
    expect(container.innerHTML).toMatch(/hit/i);
  });

  it('shows a miss result when roll + bonus < target AC', async () => {
    const ui = makeUi(ATK, TGT, { targetAC: 18 });
    // Roll 5, bonus +3 → total 8 < AC 18
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [5], result: 8, modifier: 3 });
    const container = document.createElement('div');
    await resolveAttack(ui, ATK, TGT, { name: 'Sword', attack_bonus: 3, damage: '1d6' }, container);
    expect(container.innerHTML).toMatch(/miss/i);
  });

  it('doubles damage dice on a natural 20 critical hit', async () => {
    const ui = makeUi(ATK, TGT, { targetAC: 10 });
    // Natural 20 → crit → damage formula should be doubled
    ui.diceRoller.roll
      .mockReturnValueOnce({ rolls: [20], result: 25, modifier: 5 }) // attack
      .mockReturnValueOnce({ rolls: [8, 7], result: 15, modifier: 2 }); // damage
    const container = document.createElement('div');
    await resolveAttack(ui, ATK, TGT, { name: 'Dagger', attack_bonus: 5, damage: '1d6+2', damage_type: 'piercing' }, container);
    // Verify damage roll was called with doubled dice formula (2d6+2)
    const damageCall = ui.diceRoller.roll.mock.calls[1];
    expect(damageCall[0]).toBe('2d6+2');
    expect(container.innerHTML).toMatch(/critical/i);
  });

  it('doubles ALL dice pools in a complex damage formula on a crit', async () => {
    const ui = makeUi(ATK, TGT, { targetAC: 10 });
    ui.diceRoller.roll
      .mockReturnValueOnce({ rolls: [20], result: 25, modifier: 5 }) // attack
      .mockReturnValueOnce({ rolls: [4, 4, 3, 3], result: 11, modifier: 0 }); // damage
    const container = document.createElement('div');
    // Complex formula: 2d4 + 2d6 + 5
    await resolveAttack(ui, ATK, TGT, { name: 'Super Strike', attack_bonus: 5, damage: '2d4 + 2d6 + 5' }, container);
    const damageCall = ui.diceRoller.roll.mock.calls[1];
    expect(damageCall[0]).toBe('4d4 + 4d6 + 5');
  });

  it('shows a fumble on a natural 1 regardless of total', async () => {
    const ui = makeUi(ATK, TGT, { targetAC: 5 });
    // Natural 1 even with +20 bonus
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [1], result: 21, modifier: 20 });
    const container = document.createElement('div');
    await resolveAttack(ui, ATK, TGT, { name: 'Sword', attack_bonus: 20, damage: '1d6' }, container);
    expect(container.innerHTML).toMatch(/fumble/i);
  });

  it('sends attack result to chat', async () => {
    const ui = makeUi(ATK, TGT, { targetAC: 12 });
    ui.diceRoller.roll
      .mockReturnValueOnce({ rolls: [15], result: 18, modifier: 3 })
      .mockReturnValueOnce({ rolls: [5], result: 7, modifier: 2 });
    await resolveAttack(ui, ATK, TGT, { name: 'Axe', attack_bonus: 3, damage: '1d8+2' }, null);
    expect(ui.chat._send).toHaveBeenCalledWith(
      expect.stringContaining('Fighter'),
      { vtt_action: expect.objectContaining({ type: 'attack' }) },
    );
  });
});

describe('an attack follows the roll visibility setting', () => {
  afterEach(() => { rollVisibilitySignal.value = 'public'; });

  async function attackWith(mode) {
    rollVisibilitySignal.value = mode;
    const ui = makeUi('a', 't', { targetAC: 5 });
    ui.chat._send.mockResolvedValue(true);
    ui.chat._sendToGmRoom = vi.fn().mockResolvedValue(undefined);
    ui.diceRoller.roll.mockReturnValueOnce({ rolls: [15], result: 17 }).mockReturnValueOnce({ rolls: [3], result: 4 });
    await resolveAttack(ui, 'a', 't', { name: 'Dagger', attack_bonus: 2, damage: '1d4' }, document.createElement('div'));
    return ui;
  }

  it('goes to the whole room when public', async () => {
    const ui = await attackWith('public');
    expect(ui.chat._send.mock.calls[0][1]).not.toHaveProperty('vtt_visibility');
    expect(ui._log).not.toHaveBeenCalled();
  });

  it('is flagged GM only in the room when set to GM only', async () => {
    const ui = await attackWith('hidden');
    expect(ui.chat._send).toHaveBeenCalledWith(
      expect.stringContaining('hits'),
      { vtt_visibility: 'gm', vtt_action: expect.objectContaining({ type: 'attack' }) },
    );
    expect(ui.chat._sendToGmRoom).not.toHaveBeenCalled();
  });

  it('goes to the GM room only, and is logged here, when set to the private room', async () => {
    const ui = await attackWith('gm-room');
    expect(ui.chat._send).not.toHaveBeenCalled();
    expect(ui.chat._sendToGmRoom).toHaveBeenCalledWith(
      expect.stringContaining('hits'),
      { vtt_visibility: 'gm', vtt_gm_room: true, vtt_action: expect.objectContaining({ type: 'attack' }) },
    );
    expect(ui._log).toHaveBeenCalledTimes(1);
  });

  it('never leaves this client when set to only me', async () => {
    const ui = await attackWith('self');
    expect(ui.chat._send).not.toHaveBeenCalled();
    expect(ui.chat._sendToGmRoom).not.toHaveBeenCalled();
    expect(ui._log).toHaveBeenCalledTimes(1);
  });
});
