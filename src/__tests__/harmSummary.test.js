/** A token's harm as short text, read from the overlays its ruleset draws on the map. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { harmSummary } from '../ui/harm-summary.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));

describe('harmSummary', () => {
  it('reads Fate stress boxes as ticked of total', () => {
    expect(harmSummary(ruleset('fate'), { stress: [true, false, true] })).toBe('Stress 2/3');
    expect(harmSummary(ruleset('fate'), { stress: [false, false, false] })).toBe('Stress 0/3');
  });

  it('reads Risus dice lost the same way', () => {
    expect(harmSummary(ruleset('risus'), { stress: [true, false, false, false, false, false] })).toBe('Stress 1/6');
  });

  it('reads the Savage Worlds wound badge, and nothing at zero wounds', () => {
    expect(harmSummary(ruleset('savage-worlds'), { wounds_count: 2 })).toBe('W2');
    expect(harmSummary(ruleset('savage-worlds'), { wounds_count: 0 })).toBeNull();
  });

  it('reads a pool kept off hp_current', () => {
    expect(harmSummary(ruleset('opend6'), { body_points_current: 14, body_points_max: 20 })).toBe('14/20');
  });

  it('reads every bar when a ruleset draws two', () => {
    expect(harmSummary(ruleset('gurps'), { hp_current: 9, hp_max: 12, fp_current: 8, fp_max: 10 })).toBe('9/12 8/10');
  });

  it('skips a bar with no maximum', () => {
    expect(harmSummary(ruleset('opend6'), {})).toBeNull();
  });

  it('is null for a missing ruleset or one that draws nothing', () => {
    expect(harmSummary(undefined, { hp_current: 1, hp_max: 2 })).toBeNull();
    expect(harmSummary({ token: { overlays: [{ kind: 'sparkle' }] } }, {})).toBeNull();
  });
});
