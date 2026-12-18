/** The optional `cards` block of a ruleset. */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { validateRuleset } from '../engine/validateRuleset.js';

const dir = `${process.cwd()}/src/content/rulesets`;
const load = (file) => JSON.parse(readFileSync(`${dir}/${file}`, 'utf8'));
const errorsFor = (cards) => validateRuleset({ ...load('fate.json'), cards }).errors;

describe('cards block', () => {
  it.each(readdirSync(dir))('%s is valid', (file) => {
    expect(validateRuleset(load(file)).errors).toEqual([]);
  });
  it('accepts a condition that names piles', () => {
    expect(errorsFor({ piles: [{ label: 'Checks', source: 'skills' }], conditions: [{ condition: 'stunned', reason: 'Stunned', except_piles: ['Checks'] }] })).toEqual([]);
  });
  it('is optional', () => {
    expect(errorsFor(undefined)).toEqual([]);
  });
  it.each([
    [[], 'cards.piles must be an array'],
    [{ piles: {} }, 'cards.piles must be an array'],
    [{ piles: [{ source: 'skills' }] }, 'cards.piles[0].label is required'],
    [{ piles: [{ label: 'Checks' }] }, 'cards.piles[0].source is required'],
    [{ piles: [], conditions: {} }, 'cards.conditions must be an array'],
    [{ piles: [], conditions: [{ reason: 'Stunned' }] }, 'cards.conditions[0].condition is required'],
    [{ piles: [], conditions: [{ condition: 'stunned' }] }, 'cards.conditions[0].reason is required'],
    [{ piles: [{ label: 'Checks', source: 'skills' }], conditions: [{ condition: 'stunned', reason: 'Stunned', except_piles: 'Checks' }] }, 'cards.conditions[0].except_piles must be an array of pile labels'],
    [{ piles: [{ label: 'Checks', source: 'skills' }], conditions: [{ condition: 'stunned', reason: 'Stunned', except_piles: ['Attacks'] }] }, 'cards.conditions[0].except_piles names no pile "Attacks"'],
  ])('rejects %o', (cards, error) => {
    expect(errorsFor(cards)).toContain(error);
  });
});
