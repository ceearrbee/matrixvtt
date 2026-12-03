import { describe, it, expect } from 'vitest';
import { rollNotation, MAX_ROLL_GROUPS, MAX_NOTATION_LENGTH } from '../engine/roll.js';

describe('Grouped Roll Notation Bounds', () => {
  it('rollNotation rejects grouped notation exceeding MAX_ROLL_GROUPS', () => {
    const groups = new Array(MAX_ROLL_GROUPS + 1).fill('1d6').join('|');
    expect(() => rollNotation(`{${groups}}`)).toThrow(new RegExp(`grouped notation exceeds max groups \\(${MAX_ROLL_GROUPS}\\)`));
  });

  it('rollNotation rejects notation strings exceeding MAX_NOTATION_LENGTH', () => {
    const oversized = '1d6+' + '1+'.repeat(300) + '1';
    expect(oversized.length).toBeGreaterThan(MAX_NOTATION_LENGTH);
    expect(() => rollNotation(oversized)).toThrow(new RegExp(`notation exceeds max length \\(${MAX_NOTATION_LENGTH}\\)`));
  });

  it('rollNotation accepts valid grouped expressions within bounds', () => {
    const res = rollNotation('{1d6|1d8}+2');
    expect(res).toHaveProperty('total');
    expect(res.groups).toHaveLength(2);
  });
});
