/** What a full recovery changes under each ruleset's harm model. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { recoveryPatch } from '../ui/gm/recovery.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));

describe('recoveryPatch', () => {
  it('raises hit points to the maximum and refills spell slots', () => {
    const { patch, restored } = recoveryPatch(ruleset('dnd5e'), {
      hp_current: 4, hp_max: 20, spell_slots: { 1: { total: 4, used: 3 }, 2: { total: 2, used: 0 } },
    });
    expect(patch).toEqual({ hp_current: 20, spell_slots: { 1: { total: 4, used: 0 }, 2: { total: 2, used: 0 } } });
    expect(restored).toEqual(['HP', 'spell slots']);
  });

  it('changes nothing for a source already whole', () => {
    const { patch, restored } = recoveryPatch(ruleset('dnd5e'), { hp_current: 20, hp_max: 20, spell_slots: { 1: { total: 4, used: 0 } } });
    expect(patch).toEqual({});
    expect(restored).toEqual([]);
  });

  it('clears Fate stress kept as named tracks', () => {
    const { patch, restored } = recoveryPatch(ruleset('fate'), { stress: { Physical: [true, false, true], Mental: [false, true, false] } });
    expect(patch).toEqual({ stress: { Physical: [false, false, false], Mental: [false, false, false] } });
    expect(restored).toEqual(['stress']);
  });

  it('clears stress kept as one flat array, as on a token or an older sheet', () => {
    expect(recoveryPatch(ruleset('risus'), { stress: [true, true, false] }).patch).toEqual({ stress: [false, false, false] });
  });

  it('leaves clear stress alone', () => {
    expect(recoveryPatch(ruleset('fate'), { stress: [false, false, false] }).patch).toEqual({});
    expect(recoveryPatch(ruleset('fate'), {}).patch).toEqual({});
  });

  it('zeroes wounds and lifts the out condition from a token', () => {
    const { patch, restored } = recoveryPatch(ruleset('savage-worlds'), {
      wounds_count: 3, conditions: ['shaken', 'incapacitated', 'prone'],
    });
    expect(patch).toEqual({ wounds_count: 0, conditions: ['shaken', 'prone'] });
    expect(restored).toEqual(['wounds']);
  });

  it('adds no condition list to a sheet that has none', () => {
    expect(recoveryPatch(ruleset('savage-worlds'), { wounds_count: 1 }).patch).toEqual({ wounds_count: 0 });
  });

  it('refills a pool kept off hp_current, under its own name', () => {
    const { patch, restored } = recoveryPatch(ruleset('opend6'), { body_points_current: 3, body_points_max: 18 });
    expect(patch).toEqual({ body_points_current: 18 });
    expect(restored).toEqual(['Body Points']);
  });

  it('refills every track a tracks model names', () => {
    const { patch, restored } = recoveryPatch(ruleset('gurps'), { hp_current: 2, hp_max: 12, fp_current: 1, fp_max: 10 });
    expect(patch).toEqual({ hp_current: 12, fp_current: 10 });
    expect(restored).toEqual(['HP', 'FP']);
  });

  it('skips a pool whose maximum is not set', () => {
    expect(recoveryPatch(ruleset('opend6'), { body_points_current: 3 }).patch).toEqual({});
  });

  it('ends the conditions the ruleset says a full rest clears, but not for healing', () => {
    const source = {
      hp_current: 1, hp_max: 5, conditions: ['concentration', 'prone'],
      condition_durations: { concentration: { duration_rounds: 8 }, prone: { duration_rounds: 1 } },
    };
    const { patch, restored } = recoveryPatch(ruleset('dnd5e'), source);
    expect(patch).toEqual({ hp_current: 5, conditions: ['prone'], condition_durations: { prone: { duration_rounds: 1 } } });
    expect(restored).toEqual(['HP']);
    expect(recoveryPatch(ruleset('dnd5e'), source, { slots: false }).patch).toEqual({ hp_current: 5 });
    expect(recoveryPatch(ruleset('fate'), source).patch).not.toHaveProperty('conditions');
  });

  it('does not mutate its source', () => {
    const source = { hp_current: 1, hp_max: 5, spell_slots: { 1: { total: 2, used: 2 } } };
    recoveryPatch(ruleset('dnd5e'), source);
    expect(source.hp_current).toBe(1);
    expect(source.spell_slots[1].used).toBe(2);
  });

  it('refills plain hit points under a missing ruleset', () => {
    expect(recoveryPatch(undefined, { hp_current: 1, hp_max: 5 }).patch).toEqual({ hp_current: 5 });
  });
});
