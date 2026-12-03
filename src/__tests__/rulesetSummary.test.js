/**
 * The system picker shows one plain sentence per game system, read from
 * `meta.summary`. The sentence is rulebook-facing copy, so it lives in
 * the ruleset file and not in the picker.
 */
import { describe, it, expect } from 'vitest';
import { getGameSystemPresets } from '../state/rulesets.js';
import { validateRuleset } from '../engine/validateRuleset.js';

const presets = getGameSystemPresets();

describe('ruleset meta.summary', () => {
  it.each(Object.entries(presets))('%s ships one short plain sentence', (_slug, preset) => {
    const summary = preset.meta.summary;
    expect(typeof summary).toBe('string');
    expect(summary.length).toBeGreaterThan(20);
    expect(summary.length).toBeLessThan(100);
    expect(summary.endsWith('.')).toBe(true);
    expect(summary.slice(0, -1)).not.toContain('.');
    expect(summary).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`));
  });

  it('is different for every system', () => {
    const all = Object.values(presets).map((p) => p.meta.summary);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('validateRuleset and meta.summary', () => {
  const base = () => structuredClone(presets.dnd5e);

  it('accepts a ruleset with a summary', () => {
    expect(validateRuleset(base()).valid).toBe(true);
  });

  it('accepts a ruleset without one, so imported files still load', () => {
    const rs = base();
    delete rs.meta.summary;
    expect(validateRuleset(rs).valid).toBe(true);
  });

  it('rejects a summary that is not a string', () => {
    const rs = base();
    rs.meta.summary = 42;
    const result = validateRuleset(rs);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('meta.summary must be a string');
  });
});
