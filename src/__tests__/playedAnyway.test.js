/** Shared handlers the cards call: the note in public messages, spending an action, casting without a slot. */
import { describe, it, expect, vi } from 'vitest';
import { resolveAttack } from '../ui/attack-modal.js';
import { rollAttributeCheck, rollSkillCheck } from '../ui/dice-helpers.js';
import { markCombatActionUsed } from '../ui/combat/action-economy.js';
import { castSpell } from '../ui/preview/preview-modals.js';
import { VTT_EVENTS } from '../utils/constants.js';

const roller = (result) => ({ roll: (formula) => ({ formula, rolls: [result], modifier: 0, result }) });

describe('played anyway', () => {
  it.each([[15, /damage, played anyway\.$/], [2, /misses, played anyway\.$/]])('ends the attack message, roll %i', async (roll, ending) => {
    const ui = /** @type {any} */ ({
      state: { isGM: () => true, tokens: new Map([['a', { id: 'a', name: 'A' }], ['b', { id: 'b', name: 'B', ac: 10 }]]), settings: {} },
      diceRoller: roller(roll), chat: { _send: vi.fn(async () => true) },
    });
    await resolveAttack(ui, 'a', 'b', { name: 'Axe', damage: '1d8', note: 'played anyway' }, null);
    expect(ui.chat._send.mock.calls[0][0]).toMatch(ending);
  });

  it('ends the label of a check', () => {
    const labels = [];
    const onRoll = (e) => labels.push(e.detail.label);
    window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
    const ui = /** @type {any} */ ({ state: { settings: {} }, diceRoller: roller(9), _calcModifier: () => 0 });
    rollAttributeCheck(ui, 'Agility', 8, {}, 'played anyway');
    rollSkillCheck(ui, 'Stealth', 2, {}, 'played anyway');
    rollSkillCheck(ui, 'Stealth', 2, {});
    window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
    expect(labels).toEqual(['Agility check, played anyway', 'Stealth check, played anyway', 'Stealth check']);
  });
});

describe('markCombatActionUsed', () => {
  const makeUi = (owner) => /** @type {any} */ ({
    state: {
      isGM: () => false, tokens: new Map([['t', { owner_user_id: owner }]]), widgetManager: { userId: '@me:m' },
      initiative: { active: true, current_index: 0, order: [{ token_id: 'x' }, { token_id: 't' }] }, updateInitiative: vi.fn(),
    },
    _isMyCombatTurn: () => false,
  });
  it('lets an owner spend a reaction off turn, and nobody else', async () => {
    const mine = makeUi('@me:m');
    await markCombatActionUsed(mine, 't', 'reaction_used');
    expect(mine.state.updateInitiative.mock.calls[0][0].order[1].reaction_used).toBe(true);
    const theirs = makeUi('@other:m');
    await markCombatActionUsed(theirs, 't', 'reaction_used');
    expect(theirs.state.updateInitiative).not.toHaveBeenCalled();
  });
});

describe('castSpell', () => {
  it('casts without a slot only when asked to, and leaves the slots alone', async () => {
    const caster = { id: 'c', name: 'Sora', spell_slots: { 1: { total: 1, used: 1 } } };
    const ui = /** @type {any} */ ({
      state: { spells: new Map([['s', { id: 's', name: 'Ward', level: 1 }]]), characters: new Map([['c', caster]]), updateCharacter: vi.fn() },
      _log: vi.fn(), _toast: vi.fn(),
    });
    await castSpell(ui, 's', 'c');
    expect(ui._toast).toHaveBeenCalledOnce();
    expect(ui._log).not.toHaveBeenCalled();
    await castSpell(ui, 's', 'c', { anyway: true });
    expect(ui._log.mock.calls[0][1]).toContain('no slot');
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
  });
});
