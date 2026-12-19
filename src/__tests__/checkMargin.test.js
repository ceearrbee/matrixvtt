/** Signed margin of a check against a target: roll-over and roll-under rulesets. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkMargin } from '../engine/outcomes.js';
import { validateRuleset } from '../engine/validateRuleset.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));

describe('checkMargin', () => {
  it.each([[15, 12, 3], [12, 12, 0], [9, 12, -3]])('roll over: %i against %i is %i', (total, target, want) => {
    expect(checkMargin(ruleset('dnd5e'), total, target)).toBe(want);
  });

  it.each([[10, 13, 3], [13, 13, 0], [17, 13, -4]])('roll under: %i against %i is %i', (total, target, want) => {
    expect(checkMargin(ruleset('gurps'), total, target)).toBe(want);
  });

  it('treats a ruleset without dice.target as roll over', () => {
    expect(checkMargin({ dice: { check: '1d6' } }, 5, 3)).toBe(2);
    expect(checkMargin(null, 5, 3)).toBe(2);
  });
});

describe('dice.target validation', () => {
  const base = { ...ruleset('gurps') };
  it('accepts both directions', () => {
    for (const target of ['at_or_under', 'at_or_over']) {
      expect(validateRuleset({ ...base, dice: { check: '3d6', target } }).errors ?? []).not.toContain('dice.target must be "at_or_under" or "at_or_over"');
    }
  });

  it('rejects another value', () => {
    const result = validateRuleset({ ...base, dice: { check: '3d6', target: 'under' } });
    expect(result.errors).toContain('dice.target must be "at_or_under" or "at_or_over"');
  });
});
