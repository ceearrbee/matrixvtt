/**
 * The name of the damage track comes from the ruleset ("HP", "Body Points",
 * "Harm"), so a log sentence never says HP in a system that has none.
 */
import { describe, it, expect } from 'vitest';
import { getGameSystemPresets, hitPointsLabel } from '../rulesets.js';

const presets = getGameSystemPresets();

describe('hitPointsLabel', () => {
  it.each([
    ['dnd5e', 'HP'],
    ['gurps', 'HP'],
    ['ose', 'HP'],
    ['opend6', 'Body Points'],
    ['pbta', 'Harm'],
  ])('reads %s as %s', (slug, label) => {
    expect(hitPointsLabel(presets[slug])).toBe(label);
  });

  it('falls back to HP for a stress ruleset with no damage track', () => {
    expect(hitPointsLabel(presets.fate)).toBe('HP');
  });

  it('falls back to HP when no ruleset is loaded', () => {
    expect(hitPointsLabel(undefined)).toBe('HP');
    expect(hitPointsLabel({})).toBe('HP');
  });

  it('follows a custom ruleset label', () => {
    const custom = {
      harm_model: { type: 'pool', track_key: 'vigor' },
      character_sheet: { sections: [{ kind: 'resource_track', id: 'vigor', label: 'Vigor' }] },
    };
    expect(hitPointsLabel(custom)).toBe('Vigor');
  });
});
