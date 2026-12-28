/**
 * Ruleset validator. Third-party rulesets are user-imported JSON; the
 * validator catches malformed files before the engine tries to use them.
 *
 * Returns { valid: boolean, errors: string[], warnings: string[] }.
 * Non-throwing - importers show the messages to the user.
 */

import { describe, it, expect } from 'vitest';
import { validateRuleset } from '../engine/validateRuleset.js';
import dnd5e from '../content/rulesets/dnd5e.json';
import fate from '../content/rulesets/fate.json';
import gurps from '../content/rulesets/gurps.json';

describe('validateRuleset - shipped fixtures all pass', () => {
  it('dnd5e.json validates', () => {
    const r = validateRuleset(dnd5e);
    expect(r.valid).toBe(true);
    expect(r.errors).toEqual([]);
  });

  it('fate.json validates', () => {
    expect(validateRuleset(fate).valid).toBe(true);
  });

  it('gurps.json validates', () => {
    expect(validateRuleset(gurps).valid).toBe(true);
  });
});

describe('validateRuleset - meta.guide_icon', () => {
  const errorsFor = (icon) => validateRuleset({ ...dnd5e, meta: { ...dnd5e.meta, guide_icon: icon } }).errors;

  it.each(['delapouite/dice-twenty-faces-one', 'mxc://example.org/AbC_12-3', 'mxc://example.org:8448/abc'])('accepts %s', (icon) => {
    expect(errorsFor(icon)).toEqual([]);
  });

  // A web address would tell its server who opened the room.
  it.each(['https://example.org/cover.png', 'data:image/svg+xml,<svg/>', 'javascript:alert(1)', '../../x', 'mxc://example.org', '', 7, null])('rejects %s', (icon) => {
    expect(errorsFor(icon)).toEqual([expect.stringMatching(/meta\.guide_icon/)]);
  });
});

describe('validateRuleset - required fields', () => {
  it('rejects missing meta.name', () => {
    const r = validateRuleset({ attributes: [{ key: 'a', label: 'A' }], dice: { check: '1d20' } });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /meta\.name/.test(e))).toBe(true);
  });

  it('rejects empty attributes', () => {
    const r = validateRuleset({ meta: { name: 'x' }, attributes: [], dice: { check: '1d20' } });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /attributes/.test(e))).toBe(true);
  });

  it('rejects attributes without key or label', () => {
    const r = validateRuleset({
      meta: { name: 'x' },
      attributes: [{ key: 'a' }], // missing label
      dice: { check: '1d20' },
    });
    expect(r.valid).toBe(false);
  });

  it('rejects missing dice.check', () => {
    const r = validateRuleset({ meta: { name: 'x' }, attributes: [{ key: 'a', label: 'A' }] });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /dice\.check/.test(e))).toBe(true);
  });

  it('rejects non-object input', () => {
    expect(validateRuleset(null).valid).toBe(false);
    expect(validateRuleset('oops').valid).toBe(false);
    expect(validateRuleset(42).valid).toBe(false);
  });
});

describe('validateRuleset - formula AST', () => {
  const base = {
    meta: { name: 'x' },
    attributes: [{ key: 'a', label: 'A' }],
    dice: { check: '1d20' },
  };

  it('accepts well-formed formulas', () => {
    expect(validateRuleset({
      ...base,
      formulas: { f: { $: '+', args: [1, '@x', { $: 'floor', args: [3.5] }] } },
    }).valid).toBe(true);
  });

  it('rejects unknown operators', () => {
    const r = validateRuleset({
      ...base,
      formulas: { f: { $: 'evil_exec', args: [] } },
    });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /unknown op|evil_exec/.test(e))).toBe(true);
  });

  it('rejects formulas with args that are not an array', () => {
    const r = validateRuleset({
      ...base,
      formulas: { f: { $: '+', args: 'not-an-array' } },
    });
    expect(r.valid).toBe(false);
  });

  it('allows nested formulas', () => {
    const r = validateRuleset({
      ...base,
      formulas: {
        f: { $: 'max', args: [{ $: '+', args: [1, 2] }, { $: 'lookup', args: ['t', '@x'] }] },
      },
    });
    expect(r.valid).toBe(true);
  });
});

describe('validateRuleset - harm_model', () => {
  const base = {
    meta: { name: 'x' },
    attributes: [{ key: 'a', label: 'A' }],
    dice: { check: '1d20' },
  };

  it('accepts pool with track_key', () => {
    expect(validateRuleset({ ...base, harm_model: { type: 'pool', track_key: 'hp' } }).valid).toBe(true);
  });

  it('rejects pool without track_key', () => {
    const r = validateRuleset({ ...base, harm_model: { type: 'pool' } });
    expect(r.valid).toBe(false);
  });

  it('accepts tracks with array', () => {
    expect(validateRuleset({ ...base, harm_model: { type: 'tracks', tracks: ['hp', 'fp'] } }).valid).toBe(true);
  });

  it('accepts stress with boxes array', () => {
    expect(validateRuleset({ ...base, harm_model: { type: 'stress', boxes: [1, 2, 3] } }).valid).toBe(true);
  });

  it('rejects unknown harm_model type', () => {
    const r = validateRuleset({ ...base, harm_model: { type: 'explosions' } });
    expect(r.valid).toBe(false);
  });
});

describe('validateRuleset - warnings', () => {
  it('warns when formulas reference a table not declared in tables', () => {
    const r = validateRuleset({
      meta: { name: 'x' },
      attributes: [{ key: 'a', label: 'A' }],
      dice: { check: '1d20' },
      formulas: { f: { $: 'lookup', args: ['ghost_table', '@x'] } },
      tables: { other: { 1: 2 } },
    });
    expect(r.valid).toBe(true); // warnings don't fail validation
    expect(r.warnings.some((w) => /ghost_table/.test(w))).toBe(true);
  });
});

describe('new-block validation (player-authored rulesets)', () => {
  const base = {
    meta: { name: 'Custom', spec_version: '1.0' },
    attributes: [{ key: 'guts', label: 'Guts' }],
    dice: { check: '1d10' },
  };

  it('flags overlay entries without a kind in token and character_card blocks', () => {
    const rs = {
      ...base,
      token: { overlays: [{ field: 'stress' }] },
      character_card: { overlays: [{ kind: 'pip_track' }, { field: 'x' }] },
    };
    const check = validateRuleset(rs);
    expect(check.errors.join('\n')).toContain('token.overlays[0].kind');
    expect(check.errors.join('\n')).toContain('character_card.overlays[1].kind');
  });

  it('flags preview sections without a kind', () => {
    const rs = { ...base, character_preview: { sections: [{ field: 'hooks' }] } };
    const check = validateRuleset(rs);
    expect(check.errors.join('\n')).toContain('character_preview.sections[0].kind');
  });

  it('validates character_form field shapes', () => {
    const rs = {
      ...base,
      character_form: { fields: [{ id: 'notes' }, { kind: 'row' }] },
    };
    const check = validateRuleset(rs);
    const all = check.errors.join('\n');
    expect(all).toContain('character_form.fields[0].kind');
    expect(all).toContain('character_form.fields[1].fields');
  });

  it('validates character_wizard step and field shapes', () => {
    const rs = {
      ...base,
      character_wizard: {
        steps: [
          { id: 'a', label: 'A', fields: [{ kind: 'text', id: 'name' }, { kind: 'bogus', id: 'x', label: 'X' }] },
          { id: 'b', label: 'B', kind: 'attributes', default: 'ten', standard_array: [15, 'x'] },
          { label: 'C' },
          { id: 'd', label: 'D', fields: [{ kind: 'text', id: 'k', label: 'K', append_field: 'ghost' }] },
        ],
      },
    };
    const all = validateRuleset(rs).errors.join('\n');
    expect(all).toContain('character_wizard.steps[0].fields[0].label');
    expect(all).toContain('character_wizard.steps[0].fields[1].kind');
    expect(all).toContain('character_wizard.steps[1].default');
    expect(all).toContain('character_wizard.steps[1].standard_array');
    expect(all).toContain('character_wizard.steps[2].id');
    expect(all).toContain('character_wizard.steps[2].fields');
    expect(all).toContain('character_wizard.steps[3].fields[0].append_field');
  });

  it('rejects a character_wizard without a steps array', () => {
    const all = validateRuleset({ ...base, character_wizard: {} }).errors.join('\n');
    expect(all).toContain('character_wizard.steps must be an array');
  });

  it('rejects a character_wizard with no steps or only empty steps', () => {
    const none = validateRuleset({ ...base, character_wizard: { steps: [] } }).errors.join('\n');
    expect(none).toContain('character_wizard.steps must not be empty');
    const hollow = validateRuleset({
      ...base,
      character_wizard: { steps: [{ id: 'a', label: 'A', fields: [] }] },
    }).errors.join('\n');
    expect(hollow).toContain('character_wizard.steps[0].fields must not be empty');
  });

  it('accepts a well-formed character_wizard', () => {
    const rs = {
      ...base,
      character_wizard: {
        steps: [
          { id: 'a', label: 'A', fields: [{ kind: 'text', id: 'name', label: 'Name' }, { kind: 'number', id: 'level', label: 'Level', min: 1, default: 1 }] },
          { id: 'b', label: 'B', kind: 'attributes', default: 10, standard_array: [15, 14] },
        ],
      },
    };
    const check = validateRuleset(rs);
    expect(check.valid, check.errors.join(', ')).toBe(true);
  });

  it('validates combat.common_actions and action_economy shapes', () => {
    const rs = {
      ...base,
      combat: { common_actions: [{ description: 'no label' }] },
      action_economy: [{ key: 'action_used' }],
    };
    const check = validateRuleset(rs);
    const all = check.errors.join('\n');
    expect(all).toContain('combat.common_actions[0].label');
    expect(all).toContain('action_economy[0].title');
  });

  it('accepts an empty action_economy and well-formed new blocks', () => {
    const rs = {
      ...base,
      action_economy: [],
      token: { overlays: [{ kind: 'pip_track', field: 'stress', count: 6 }] },
      character_card: { overlays: [{ kind: 'text', field: 'pools' }] },
      character_form: { fields: [{ kind: 'attributes' }, { kind: 'row', fields: [{ kind: 'text', id: 'motto', label: 'Motto' }] }] },
      combat: { common_actions: [{ label: 'Strike' }] },
      character_preview: { sections: [{ kind: 'attributes' }] },
    };
    const check = validateRuleset(rs);
    expect(check.valid, check.errors.join(', ')).toBe(true);
  });

  it('accepts a boolean light flag on a sheet section', () => {
    const rs = { ...base, character_sheet: { sections: [{ kind: 'attributes', light: true }, { kind: 'notes', light: false }] } };
    const check = validateRuleset(rs);
    expect(check.valid, check.errors.join(', ')).toBe(true);
  });

  it('rejects a light flag that is not a boolean', () => {
    const rs = { ...base, character_sheet: { sections: [{ kind: 'attributes', light: 'yes' }] } };
    const check = validateRuleset(rs);
    expect(check.errors).toContain('character_sheet.sections[0].light must be true or false');
  });
  describe('starter_npcs', () => {
    const foe = { name: 'Lookout', hp: 4, notes: 'Watches the stairs.', fields: { ac: 12, attributes: { a: 3 } } };

    it('accepts well-formed sample foes', () => {
      const check = validateRuleset({ ...base, starter_npcs: [foe, { name: 'Leader' }] });
      expect(check.valid, check.errors.join(', ')).toBe(true);
    });

    it('rejects an empty or non-array list', () => {
      expect(validateRuleset({ ...base, starter_npcs: [] }).errors).toContain('starter_npcs must be a non-empty array');
      expect(validateRuleset({ ...base, starter_npcs: {} }).errors).toContain('starter_npcs must be a non-empty array');
    });

    it('rejects an entry with no name, bad notes, bad hp or bad fields', () => {
      const all = validateRuleset({
        ...base,
        starter_npcs: [{ hp: 3 }, { name: 'a', notes: 4 }, { name: 'b', hp: 0 }, { name: 'c', hp: 2.5 }, { name: 'd', fields: [] }, 'x'],
      }).errors;
      expect(all).toContain('starter_npcs[0].name is required');
      expect(all).toContain('starter_npcs[1].notes must be a string');
      expect(all).toContain('starter_npcs[2].hp must be a whole number of at least 1');
      expect(all).toContain('starter_npcs[3].hp must be a whole number of at least 1');
      expect(all).toContain('starter_npcs[4].fields must be an object');
      expect(all).toContain('starter_npcs[5] must be an object');
    });

    it('rejects fields the scene sets itself', () => {
      const errors = validateRuleset({
        ...base, starter_npcs: [{ name: 'a', fields: { id: 'x', hp_current: 3, type: 'pc' } }],
      }).errors;
      expect(errors.filter((e) => e.includes('is set by the scene'))).toHaveLength(3);
    });
  });
});
