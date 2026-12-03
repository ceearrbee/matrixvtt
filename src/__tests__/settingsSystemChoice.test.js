/**
 * Settings Save keeps the campaign's current ruleset config unless the GM
 * picked a different system, so imported and customized rulesets survive
 * an unrelated save. The ruleset list offers the current custom system.
 */
import { describe, it, expect } from 'vitest';
import { systemConfigFor, rulesetOptions } from '../ui/settings/system-choice.js';

const presets = {
  dnd5e: { meta: { name: 'D&D 5e' } },
  fate: { meta: { name: 'FATE' } },
};
const custom = { meta: { name: 'My Homebrew' }, attributes: [{ key: 'guts' }] };

describe('systemConfigFor', () => {
  it('keeps the current config when the system is unchanged', () => {
    const settings = { system: 'custom', systemConfig: custom };
    expect(systemConfigFor('custom', settings, presets)).toBe(custom);
  });

  it('keeps a customised copy of a preset when the system is unchanged', () => {
    const tweaked = { meta: { name: 'D&D 5e' }, extra: true };
    expect(systemConfigFor('dnd5e', { system: 'dnd5e', systemConfig: tweaked }, presets)).toBe(tweaked);
  });

  it('uses the preset when the GM picks a different system', () => {
    expect(systemConfigFor('fate', { system: 'custom', systemConfig: custom }, presets)).toBe(presets.fate);
  });

  it('falls back to the preset when no config is stored', () => {
    expect(systemConfigFor('dnd5e', { system: 'dnd5e' }, presets)).toBe(presets.dnd5e);
  });
});

describe('rulesetOptions', () => {
  it('lists the presets', () => {
    expect(Object.keys(rulesetOptions(presets, { system: 'dnd5e' }))).toEqual(['dnd5e', 'fate']);
  });

  it('adds the current custom system first', () => {
    const options = rulesetOptions(presets, { system: 'custom', systemConfig: custom });
    expect(Object.keys(options)).toEqual(['custom', 'dnd5e', 'fate']);
    expect(options.custom).toBe(custom);
  });
});
