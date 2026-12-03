/**
 * Pure mapping from a vtt_action payload to the float shown over the target
 * token. Returns null for every action that has no map result.
 */
import { describe, it, expect } from 'vitest';
import { actionFloatFor } from '../map/layers/action-floats.js';
import { ACTION_TYPES, ATTACK_OUTCOMES } from '../utils/constants.js';
import { HP_COLORS } from '../utils/ui-constants.js';

const base = { v: 1, action_id: 'a1', target_token_id: 't-zombie' };
const damage = (delta, extra = {}) => ({ ...base, type: ACTION_TYPES.DAMAGE, delta, ...extra });
const heal = (delta, extra = {}) => ({ ...base, type: ACTION_TYPES.HEAL, delta, ...extra });
const attack = (outcome, extra = {}) => ({ ...base, type: ACTION_TYPES.ATTACK, outcome, ...extra });

describe('actionFloatFor damage and heal', () => {
  it('shows damage as a negative number in the danger colour', () => {
    expect(actionFloatFor(damage(-8))).toEqual({
      text: '-8', colorKey: 'DANGER', tokenId: 't-zombie',
    });
  });

  it('shows a heal as a positive number in the good colour', () => {
    expect(actionFloatFor(heal(5))).toEqual({
      text: '+5', colorKey: 'GOOD', tokenId: 't-zombie',
    });
  });

  it('takes the sign from the type, not from the delta', () => {
    expect(actionFloatFor(damage(8)).text).toBe('-8');
    expect(actionFloatFor(heal(-5)).text).toBe('+5');
  });

  it('rounds fractional deltas', () => {
    expect(actionFloatFor(damage(-12.4)).text).toBe('-12');
    expect(actionFloatFor(heal(2.6)).text).toBe('+3');
  });

  it('shows "hit" without the number when the viewer may not see HP', () => {
    expect(actionFloatFor(damage(-8), { showNumber: false })).toEqual({
      text: 'hit', colorKey: 'DANGER', tokenId: 't-zombie',
    });
  });

  it('shows "healed" without the number when the viewer may not see HP', () => {
    expect(actionFloatFor(heal(5), { showNumber: false })).toEqual({
      text: 'healed', colorKey: 'GOOD', tokenId: 't-zombie',
    });
  });

  it('ignores an hp field: only the viewer-side flag decides', () => {
    expect(actionFloatFor(damage(-8, { hp: { after: 14, max: 22 } }), { showNumber: false }).text).toBe('hit');
    expect(actionFloatFor(damage(-8), { showNumber: true }).text).toBe('-8');
  });

  it('shows nothing for a missing, zero or non-finite delta', () => {
    expect(actionFloatFor({ ...base, type: ACTION_TYPES.DAMAGE })).toBeNull();
    expect(actionFloatFor(damage(0))).toBeNull();
    expect(actionFloatFor(heal(0))).toBeNull();
    expect(actionFloatFor(damage(Infinity))).toBeNull();
  });
});

describe('actionFloatFor attacks', () => {
  it.each([ATTACK_OUTCOMES.MISS, ATTACK_OUTCOMES.FUMBLE])('shows "miss" for a %s', (outcome) => {
    expect(actionFloatFor(attack(outcome))).toEqual({
      text: 'miss', colorKey: 'NEUTRAL', tokenId: 't-zombie',
    });
  });

  it.each([ATTACK_OUTCOMES.HIT, ATTACK_OUTCOMES.CRIT])(
    'shows nothing for a %s: the damage event that follows carries the result',
    (outcome) => {
      expect(actionFloatFor(attack(outcome, { delta: -8 }))).toBeNull();
    },
  );

  it('shows nothing for an attack with no outcome', () => {
    expect(actionFloatFor(attack(undefined))).toBeNull();
  });
});

describe('actionFloatFor everything else', () => {
  it.each([
    ACTION_TYPES.ROLL, ACTION_TYPES.TURN, ACTION_TYPES.ROUND,
    ACTION_TYPES.COMBAT_START, ACTION_TYPES.COMBAT_END,
  ])('shows nothing for a %s action', (type) => {
    expect(actionFloatFor({ ...base, type, delta: -8, outcome: ATTACK_OUTCOMES.MISS })).toBeNull();
  });

  it('shows nothing without a target token', () => {
    expect(actionFloatFor({ v: 1, type: ACTION_TYPES.DAMAGE, action_id: 'a', delta: -8 })).toBeNull();
  });

  it('shows nothing for a missing action', () => {
    expect(actionFloatFor(null)).toBeNull();
    expect(actionFloatFor(undefined)).toBeNull();
  });

  it('names an HP_COLORS entry for damage and heal, and the neutral ink for a miss', () => {
    for (const float of [actionFloatFor(damage(-8)), actionFloatFor(heal(5))]) {
      expect(HP_COLORS[float.colorKey]).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(actionFloatFor(attack(ATTACK_OUTCOMES.MISS)).colorKey).toBe('NEUTRAL');
  });

});
