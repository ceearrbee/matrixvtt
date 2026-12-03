import { describe, it, expect } from 'vitest';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { ACTION_TYPES, ATTACK_OUTCOMES, VTT_ACTION_VERSION } from '../utils/constants.js';

const full = {
  v: VTT_ACTION_VERSION,
  type: ACTION_TYPES.ATTACK,
  action_id: 'act-1',
  round: 2,
  turn_token_id: 'tok-a',
  actor_token_id: 'tok-a',
  target_token_id: 'tok-z',
  roll: { total: 17 },
  outcome: ATTACK_OUTCOMES.HIT,
  delta: -8,
  hp: { after: 14, max: 22 },
};

describe('parseVttAction', () => {
  it('accepts a full payload and returns it unchanged', () => {
    expect(parseVttAction(full)).toEqual(full);
  });

  it('accepts a payload with only v, type and action_id', () => {
    const min = { v: 1, type: ACTION_TYPES.COMBAT_END, action_id: 'act-2' };
    expect(parseVttAction(min)).toEqual(min);
  });

  it.each(Object.values(ACTION_TYPES))('accepts type %s', (type) => {
    expect(parseVttAction({ v: 1, type, action_id: 'a' })).not.toBeNull();
  });

  it('ignores a vs value an older client sent', () => {
    const p = { ...full, roll: { total: 9, vs: 13 } };
    expect(parseVttAction(p).roll).toEqual({ total: 9 });
  });

  it('drops keys the schema does not know', () => {
    const out = parseVttAction({ ...full, secret: 'x', roll: { total: 3, extra: 1 } });
    expect(out).not.toHaveProperty('secret');
    expect(out.roll).toEqual({ total: 3 });
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'damage'],
    ['an array', []],
    ['an empty object', {}],
    ['an unknown version', { ...full, v: 2 }],
    ['a missing version', { type: 'damage', action_id: 'a' }],
    ['an unknown type', { ...full, type: 'explode' }],
    ['a missing action_id', { v: 1, type: 'damage' }],
    ['an empty action_id', { ...full, action_id: '' }],
    ['an oversized action_id', { ...full, action_id: 'x'.repeat(200) }],
    ['a non-string token id', { ...full, actor_token_id: 7 }],
    ['a negative round', { ...full, round: -1 }],
    ['a fractional round', { ...full, round: 1.5 }],
    ['a NaN delta', { ...full, delta: NaN }],
    ['a string delta', { ...full, delta: '-8' }],
    ['a roll without total', { ...full, roll: {} }],
    ['a non-finite roll total', { ...full, roll: { total: Infinity } }],
    ['a roll that is not an object', { ...full, roll: 17 }],
    ['an hp without max', { ...full, hp: { after: 4 } }],
    ['a negative hp max', { ...full, hp: { after: 4, max: -1 } }],
    ['an unknown outcome', { ...full, outcome: 'glancing' }],
  ])('returns null for %s', (_label, raw) => {
    expect(parseVttAction(raw)).toBeNull();
  });
});
