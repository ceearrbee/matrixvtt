import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { resolveAttack } from '../ui/attack-modal.js';
import { openAttackResolveModal } from '../ui/AttackModal.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { tokensSignal } from '../state/signals.js';
import { rollVisibilitySignal } from '../state/ui-signals.js';
import { VTT_ACTION_FIELD, ACTION_TYPES } from '../utils/constants.js';

const ATTACKER = 'tok-pc';
const NPC_TARGET = 'tok-goblin';
const NPC_TARGET_2 = 'tok-orc';

function makeUi({ isGM = false } = {}) {
  const tokens = new Map([
    [ATTACKER, { id: ATTACKER, name: 'Aria', ac: 15, owner_user_id: '@p1:m', map_id: 'm1' }],
    [NPC_TARGET, { id: NPC_TARGET, name: 'Goblin', ac: 14, type: 'npc', map_id: 'm1' }],
    [NPC_TARGET_2, { id: NPC_TARGET_2, name: 'Orc', ac: 13, type: 'npc', map_id: 'm1' }],
  ]);
  tokensSignal.value = tokens;
  return {
    widgetManager: { userId: '@p1:m' },
    state: {
      roomMapId: 'm1',
      tokens,
      settings: { systemConfig: { combat: { critThreshold: 20, fumbleThreshold: 1, defenseKey: 'ac' }, rolls: {} } },
      isGM: () => isGM,
      widgetManager: { userId: '@p1:m' },
    },
    diceRoller: {
      roll: vi.fn()
        .mockReturnValueOnce({ rolls: [15], result: 20, modifier: 5 })
        .mockReturnValueOnce({ rolls: [5], result: 8, modifier: 3 })
        .mockReturnValueOnce({ rolls: [14], result: 19, modifier: 5 })
        .mockReturnValueOnce({ rolls: [4], result: 7, modifier: 3 }),
    },
    mapRenderer: { applyDamage: vi.fn().mockResolvedValue({}) },
    markCombatActionUsed: vi.fn().mockResolvedValue({}),
    chat: { _send: vi.fn().mockResolvedValue({}) },
    _toast: vi.fn(),
    _log: vi.fn(),
  };
}

function flush() { return new Promise((r) => setTimeout(r, 20)); }

describe('Item 3D: player attack permissions, AC leak, and single-roll guard', () => {
  beforeEach(() => { tokensSignal.value = new Map(); });
  afterEach(() => { closeAllOpenModals(); tokensSignal.value = new Map(); });

  it('hides target AC from non-GM players in resolveAttack while GM still sees it', async () => {
    const playerUi = makeUi({ isGM: false });
    const playerBox = document.createElement('div');
    await resolveAttack(playerUi, ATTACKER, NPC_TARGET, { name: 'Sword', attack_bonus: 5, damage: '1d6+3' }, playerBox);
    expect(playerBox.textContent).toMatch(/Hit: rolled 20/i);
    expect(playerBox.textContent).not.toContain('AC 14');
    expect(playerBox.textContent).not.toContain('14');

    const gmUi = makeUi({ isGM: true });
    const gmBox = document.createElement('div');
    await resolveAttack(gmUi, ATTACKER, NPC_TARGET, { name: 'Sword', attack_bonus: 5, damage: '1d6+3' }, gmBox);
    expect(gmBox.textContent).toContain('vs AC 14');
  });

  it('replaces Apply damage with Post damage to chat for unowned targets and never calls applyDamage', async () => {
    const ui = makeUi({ isGM: false });
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, NPC_TARGET);

    const rollBtn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Roll Attack'));
    fireEvent.click(rollBtn);
    await flush();

    expect(document.querySelector('#apply-damage-btn')).toBeNull();
    const postBtn = document.querySelector('#post-damage-btn');
    expect(postBtn).not.toBeNull();
    expect(postBtn.textContent).toMatch(/Post .*damage to chat/i);

    fireEvent.click(postBtn);
    await flush();
    expect(ui.mapRenderer.applyDamage).not.toHaveBeenCalled();
    expect(ui.chat._send).toHaveBeenCalledWith(expect.stringContaining('(GM to apply)'), expect.any(Object));
    expect(ui.markCombatActionUsed).toHaveBeenCalledWith(ATTACKER, 'action_used');
    expect(postBtn.disabled).toBe(true);
  });

  it('posts the damage under the attack action_id so the log shows one card', async () => {
    const ui = makeUi({ isGM: false });
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, NPC_TARGET);
    fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Roll Attack')));
    await flush();
    fireEvent.click(document.querySelector('#post-damage-btn'));
    await flush();

    const [attackCall, postCall] = ui.chat._send.mock.calls;
    const attack = attackCall[1][VTT_ACTION_FIELD];
    const posted = postCall[1][VTT_ACTION_FIELD];
    expect(attack.type).toBe(ACTION_TYPES.ATTACK);
    expect(posted).toMatchObject({
      type: ACTION_TYPES.DAMAGE,
      action_id: attack.action_id,
      actor_token_id: ATTACKER,
      target_token_id: NPC_TARGET,
    });
    // Nothing is applied yet, so the post carries no amount to float or total.
    expect(posted).not.toHaveProperty('delta');
  });

  it('posts the damage under the same roll visibility as the attack', async () => {
    rollVisibilitySignal.value = 'hidden';
    try {
      const ui = makeUi({ isGM: false });
      await openAttackResolveModal(ui, ATTACKER, { name: 'Shortsword', attack_bonus: 5, damage: '1d6+3' }, NPC_TARGET);
      fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Roll Attack')));
      await flush();
      fireEvent.click(document.querySelector('#post-damage-btn'));
      await flush();
      const [attackCall, postCall] = ui.chat._send.mock.calls;
      expect(attackCall[1]).toHaveProperty('vtt_visibility', 'gm');
      expect(postCall[0]).toContain('(GM to apply)');
      expect(postCall[1]).toHaveProperty('vtt_visibility', 'gm');
    } finally {
      rollVisibilitySignal.value = 'public';
    }
  });

  it('does not list a target the player cannot see', async () => {
    const ui = makeUi({ isGM: false });
    ui.state.isTokenVisibleToPlayer = (t) => t.id !== NPC_TARGET_2;
    await openAttackResolveModal(ui, ATTACKER, { name: 'Shortsword', attack_bonus: 5, damage: '1d6+3' }, NPC_TARGET);
    const names = [...document.querySelectorAll('#attack-target option')].map((o) => o.textContent);
    expect(names).toEqual(['Goblin']);
  });

  it('locks Roll Attack after one roll and unlocks when target changes', async () => {
    const ui = makeUi({ isGM: false });
    await openAttackResolveModal(ui, ATTACKER, {
      name: 'Shortsword', attack_bonus: 5, damage: '1d6+3', damage_type: 'piercing',
    }, NPC_TARGET);

    const rollBtn = /** @type {HTMLButtonElement} */ ([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Roll Attack')));
    fireEvent.click(rollBtn);
    await flush();

    expect(ui.diceRoller.roll).toHaveBeenCalledTimes(2);
    expect(rollBtn.disabled).toBe(true);

    // Clicking disabled button again must not re-roll
    fireEvent.click(rollBtn);
    await flush();
    expect(ui.diceRoller.roll).toHaveBeenCalledTimes(2);

    // Changing target resets the lock
    const select = /** @type {HTMLSelectElement} */ (document.querySelector('#attack-target'));
    fireEvent.change(select, { target: { value: NPC_TARGET_2 } });
    await flush();
    expect(rollBtn.disabled).toBe(false);
  });
});
