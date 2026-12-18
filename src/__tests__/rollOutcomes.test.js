/** What a roll means under a ruleset: result bands, raises, critical failures, and a reroll that keeps the better total. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { raisesOver, settleRoll } from '../engine/outcomes.js';
import { rollNotation } from '../engine/roll.js';
import { validateRuleset } from '../engine/validateRuleset.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const pbta = ruleset('pbta');
const sw = ruleset('savage-worlds');
const label = (rs, total, rolls = [2, 3]) => settleRoll(rs, { total, rolls }).outcome?.label;

describe('settleRoll', () => {
  it.each([[12, 'Full hit'], [10, 'Full hit'], [9, 'Partial hit'], [7, 'Partial hit'], [6, 'Miss'], [-1, 'Miss']])('three bands: %i is "%s"', (total, want) => {
    expect(label(pbta, total)).toBe(want);
  });

  it.each([[3, 'Failure'], [4, 'Success'], [7, 'Success'], [8, 'Success, 1 raise'], [12, 'Success, 2 raises']])('target and raises: %i is "%s"', (total, want) => {
    expect(label(sw, total)).toBe(want);
  });

  it('names a critical failure when every die shows 1, whatever the bonus', () => {
    expect(settleRoll(sw, { total: 6, rolls: [1, 1] }).outcome).toMatchObject({ label: 'Critical failure', final: true });
    expect(label(pbta, 2, [1, 1])).toBe('Miss');
  });

  it('keeps the better total of a reroll', () => {
    expect(settleRoll(sw, { total: 3, rolls: [3, 2] }, 5)).toMatchObject({ total: 5, stands: true, outcome: { label: 'Success' } });
    expect(settleRoll(sw, { total: 9, rolls: [5, 4] }, 5)).toMatchObject({ total: 9, stands: false });
    expect(settleRoll(sw, { total: 2, rolls: [1, 1] }, 5)).toMatchObject({ total: 2, stands: false, outcome: { final: true } });
  });

  it('gives no outcome where the ruleset names none', () => {
    expect(settleRoll(ruleset('fate'), { total: 3, rolls: [1] })).toEqual({ total: 3, stands: false, outcome: null });
    expect(settleRoll(undefined, { total: 3, rolls: [3] }).outcome).toBeNull();
  });
});

describe('raisesOver', () => {
  it.each([[5, 0], [8, 0], [9, 1], [13, 2], [1, 0]])('%i against 5 gives %i', (total, raises) => {
    expect(raisesOver(sw, total, 5)).toBe(raises);
  });
  it('is 0 in a ruleset without raises', () => expect(raisesOver(pbta, 40, 5)).toBe(0));
});

describe('a sum of dice', () => {
  it('adds pools of different sizes and one bonus', () => {
    const faces = [6, 2, 3];
    const rng = () => (faces.shift() - 0.5) / 6;
    expect(rollNotation('1d6!+1d6!+2', { rng })).toMatchObject({ rolls: [6, 2, 3], modifier: 2, total: 13 });
  });
  it('leaves a grouped roll and its bonus alone', () => {
    expect(rollNotation('{1d8!|1d6!}+2', { rng: () => 0 })).toMatchObject({ rolls: [1, 1], modifier: 2, total: 3 });
  });
  it('refuses a broken or endless sum', () => {
    expect(() => rollNotation('1d6+d')).toThrow();
    expect(() => rollNotation(Array(21).fill('1d6').join('+'))).toThrow(/max/);
  });
});

describe('validation', () => {
  const errors = (patch) => validateRuleset({ ...sw, ...patch }).errors;

  it.each(['savage-worlds', 'pbta', 'fate'])('%s is valid', (name) => expect(validateRuleset(ruleset(name)).errors).toEqual([]));

  it.each([
    [{ dice: { ...sw.dice, outcomes: {} } }, 'dice.outcomes must be an array'],
    [{ dice: { ...sw.dice, outcomes: [{ key: 'a' }] } }, 'dice.outcomes[0].label is required'],
    [{ dice: { ...sw.dice, outcomes: [{ label: 'A' }] } }, 'dice.outcomes[0].key is required'],
    [{ dice: { ...sw.dice, outcomes: [{ key: 'a', label: 'A', min: '4' }] } }, 'dice.outcomes[0].min must be a number'],
    [{ dice: { ...sw.dice, raise: 0 } }, 'dice.raise must be a number above 0'],
    [{ skills: [{ key: 's', label: 'S', results: { nope: 'x' } }] }, 'skills[0].results.nope is not a key of dice.outcomes'],
    [{ skills: [{ key: 's', label: 'S', results: { success: 4 } }] }, 'skills[0].results.success must be a string'],
    [{ harm_model: { ...sw.harm_model, count_field: undefined } }, 'harm_model.count_field is required with resist_field'],
    [{ character_sheet: { sections: [{ kind: 'resource_pool', field: 'bennies', reroll: {} }] } }, 'character_sheet.sections[0].reroll.label is required'],
  ])('rejects %o', (patch, error) => expect(errors(patch)).toContain(error));
});

describe('moves of the bundled ruleset', () => {
  it('keep their three results apart from the trigger', () => {
    expect(pbta.skills).toHaveLength(7);
    for (const move of pbta.skills) {
      expect(Object.keys(move.results)).toEqual(['full', 'partial', 'miss']);
      expect(move.description).not.toMatch(/10\+|7-9|6-/);
    }
  });
});
