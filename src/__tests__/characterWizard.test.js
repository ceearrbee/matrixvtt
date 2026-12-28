/**
 * Character creation wizard tests
 *
 * buildCharacterFromWizardData(data, system) merges wizard form data into a
 * partial character object ready for createCharacter().
 */

import './helpers/classic-look.js';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/preact';
import { h } from 'preact';
import { buildCharacterFromWizardData, getWizardSteps } from '../ui/character-wizard/wizard-data.js';
import { CharacterSheet } from '../ui/CharacterSheet.jsx';
import { ENTITY_TYPES } from '../utils/constants.js';
import dnd5e from '../content/rulesets/dnd5e.json';
import risus from '../content/rulesets/risus.json';
import fate from '../content/rulesets/fate.json';

describe('buildCharacterFromWizardData', () => {
  const baseData = {
    name: 'Aelindra',
    species: 'Elf',
    class_level: 'Ranger',
    background: 'Outlander',
    level: 3,
    hp_max: 24,
    ac: 15,
    speed: 30,
    str: 10,
    dex: 16,
    con: 14,
    int: 12,
    wis: 14,
    cha: 8,
  };

  it('maps all wizard fields to the character object', () => {
    const char = buildCharacterFromWizardData(baseData, dnd5e);

    expect(char.name).toBe('Aelindra');
    expect(char.species).toBe('Elf');
    expect(char.class_level).toBe('Ranger 3');
    expect(char.background).toBe('Outlander');
    expect(char.level).toBe(3);
    expect(char.hp_max).toBe(24);
    expect(char.hp_current).toBe(24);
    expect(char.ac).toBe(15);
    expect(char.speed).toBe(30);
    expect(char.attributes.str).toBe(10);
    expect(char.attributes.dex).toBe(16);
    expect(char.attributes.con).toBe(14);
    expect(char.attributes.int).toBe(12);
    expect(char.attributes.wis).toBe(14);
    expect(char.attributes.cha).toBe(8);
    expect(char.type).toBe(ENTITY_TYPES.PC);
  });

  it('handles missing fields with sensible defaults', () => {
    // Only name provided
    const char = buildCharacterFromWizardData({ name: 'Minimal' }, dnd5e);

    expect(char.name).toBe('Minimal');
    expect(char.level).toBe(1);
    expect(char.hp_max).toBeNull(); // Current implementation uses data.hp_max ?? null
    expect(char.ac).toBe(10);
    expect(char.attributes.str).toBe(10);
    expect(char.attributes.wis).toBe(10);
  });

  it('handles an entirely empty data object', () => {
    const char = buildCharacterFromWizardData({}, dnd5e);

    expect(char.name).toBe('');
    expect(char.level).toBe(1);
    expect(char.attributes.str).toBe(10);
  });

  it('correctly syncs hp_current to hp_max', () => {
    const char = buildCharacterFromWizardData({ name: 'Bob', hp_max: 42 }, dnd5e);
    expect(char.hp_max).toBe(42);
    expect(char.hp_current).toBe(42);
  });

  it('renders wizard-created D&D 5e character with non-blank attributes, species, and class/level in CharacterSheet', () => {
    const char = { id: 'chr-wiz', ...buildCharacterFromWizardData(baseData, dnd5e) };
    const ui = /** @type {any} */ ({
      state: {
        isGM: () => false,
        canEditEntity: () => true,
        getCurrentCharacter: () => char,
        hasTokenForSheet: () => false,
        characters: new Map([[char.id, char]]),
        items: new Map(),
        spells: new Map(),
        tokens: new Map(),
        settings: { system: 'dnd5e', systemConfig: dnd5e },
      },
      widgetManager: { userId: '@player:s' },
      _deriveCharacterSaves: () => ({}),
      claimCharacter: vi.fn(),
      unclaimCharacter: vi.fn(),
    });
    const { container } = render(h(CharacterSheet, { ui }));
    const subtitle = container.querySelector('.entity-subtitle')?.textContent ?? '';
    expect(subtitle).toContain('Ranger 3');
    expect(subtitle).toContain('Elf');
    const abValues = Array.from(container.querySelectorAll('.ab__value')).map((el) => el.textContent);
    expect(abValues).toEqual(expect.arrayContaining(['10', '16', '14', '12', '8']));
    expect(abValues.every((v) => v !== '')).toBe(true);
  });

  it('non-d20 systems get ruleset attributes, not D&D fields', () => {
    const char = buildCharacterFromWizardData(
      { name: 'Dirk', cliche1: 4, cliche2: 3 },
      risus,
    );
    expect(char.name).toBe('Dirk');
    expect(char.attributes).toMatchObject({ cliche1: 4, cliche2: 3 });
    expect(char.attributes.strength).toBeUndefined();
    expect(char.ac).toBeUndefined();
    expect(char.hp_max).toBeUndefined();
    expect(char.speed).toBeUndefined();
    expect(char.type).toBe(ENTITY_TYPES.PC);
  });

  it('missing generic attribute values default to the attribute minimum', () => {
    const char = buildCharacterFromWizardData({ name: 'Min' }, risus);
    expect(char.attributes.cliche1).toBe(0);
  });
});

describe('getWizardSteps', () => {
  it('dnd5e keeps its three D&D-shaped steps with ruleset keys', () => {
    const steps = getWizardSteps(dnd5e);
    expect(steps).toHaveLength(3);
    expect(steps[0].fields.map((f) => f.key)).toEqual(['name', 'species', 'class_level', 'background']);
    expect(steps[1].fields.map((f) => f.key)).toEqual(['str', 'dex', 'con', 'int', 'wis', 'cha']);
    expect(steps[2].fields.map((f) => f.key)).toContain('hp_max');
  });

  it('ruleset-driven systems never ask for HP Max or AC', () => {
    for (const [slug, rs] of [['risus', risus], ['fate', fate]]) {
      const keys = getWizardSteps(rs).flatMap((s) => s.fields.map((f) => f.key));
      expect(keys, slug).not.toContain('hp_max');
      expect(keys, slug).not.toContain('ac');
    }
  });

  it('risus asks for its cliché dice with the ruleset labels', () => {
    const steps = getWizardSteps(risus);
    const attrStep = steps.find((s) => s.id === 'attributes');
    expect(attrStep.fields.map((f) => f.key)).toEqual(risus.attributes.map((a) => a.key));
    expect(attrStep.fields[0].label).toBe('Cliché 1 dice');
    expect(attrStep.fields[0].type).toBe('int');
  });

  it('a missing ruleset degrades to a name-only wizard', () => {
    const steps = getWizardSteps(undefined);
    expect(steps.flatMap((s) => s.fields.map((f) => f.key))).toEqual(['name']);
  });
});

describe('ruleset-declared wizard (character_wizard block)', () => {
  it('step 1 asks for the class only, labelled Class', () => {
    const field = getWizardSteps(dnd5e)[0].fields.find((f) => f.key === 'class_level');
    expect(field.label).toBe('Class');
    expect(getWizardSteps(dnd5e)[2].fields.find((f) => f.key === 'level').label).toBe('Level');
  });

  it('stores the class and the Level answer together as class_level', () => {
    const char = buildCharacterFromWizardData({ class_level: 'Ranger', level: 3 }, dnd5e);
    expect(char.class_level).toBe('Ranger 3');
    expect(char.level).toBe(3);
  });

  it('a blank Level stores level 1 and a blank class stays blank', () => {
    expect(buildCharacterFromWizardData({ class_level: 'Rogue' }, dnd5e).class_level).toBe('Rogue 1');
    expect(buildCharacterFromWizardData({ level: 4 }, dnd5e).class_level).toBe('');
  });

  it('the ability step carries the ruleset default and standard array', () => {
    const stats = getWizardSteps(dnd5e).find((s) => s.id === 'stats');
    expect(stats.fields.map((f) => f.default)).toEqual([10, 10, 10, 10, 10, 10]);
    expect(stats.standardArray).toEqual([15, 14, 13, 12, 10, 8]);
  });

  it('follows the block under any system slug, with no slug check', () => {
    const custom = {
      attributes: [{ key: 'grit', label: 'Grit', min: 0 }],
      character_wizard: {
        steps: [
          { id: 'name', label: 'Who', fields: [{ kind: 'text', id: 'name', label: 'Name' }] },
          { id: 'stats', label: 'Stats', kind: 'attributes', default: 5 },
        ],
      },
    };
    const steps = getWizardSteps(custom);
    expect(steps.map((s) => s.label)).toEqual(['Who', 'Stats']);
    expect(buildCharacterFromWizardData({ name: 'Mo' }, custom).attributes.grit).toBe(5);
  });

  it('copies hp_max to hp_current and fills declared defaults', () => {
    const char = buildCharacterFromWizardData({ name: 'Bob', hp_max: 12 }, dnd5e);
    expect(char.hp_current).toBe(12);
    expect(char.speed).toBe(30);
    expect(char.ac).toBe(10);
  });

  it('a ruleset without the block gets name plus its attributes at any slug', () => {
    const noBlock = { attributes: [{ key: 'str', label: 'Strength', min: 1 }] };
    const steps = getWizardSteps(noBlock);
    expect(steps.flatMap((s) => s.fields.map((f) => f.key))).toEqual(['name', 'str']);
    expect(steps[1].fields[0].default).toBe(1);
    expect(steps[1].standardArray).toBeUndefined();
  });
});

describe('a malformed character_wizard block', () => {
  const attrs = [{ key: 'grit', label: 'Grit', min: 0 }];
  const generic = (rs) => getWizardSteps(rs).flatMap((s) => s.fields.map((f) => f.key));

  it.each([
    ['no steps', { steps: [] }],
    ['only empty steps', { steps: [{ id: 'a', label: 'A', fields: [] }] }],
    ['steps that are not a list', { steps: 'nope' }],
    ['a step with no field list', { steps: [{ id: 'a', label: 'A' }] }],
  ])('%s falls back to the generic steps', (_name, block) => {
    expect(generic({ attributes: attrs, character_wizard: block })).toEqual(['name', 'grit']);
  });

  it('drops an empty step but keeps the others', () => {
    const rs = {
      attributes: attrs,
      character_wizard: {
        steps: [
          { id: 'a', label: 'A', fields: [] },
          { id: 'b', label: 'B', fields: [{ kind: 'text', id: 'name', label: 'Name' }] },
        ],
      },
    };
    expect(getWizardSteps(rs).map((s) => s.id)).toEqual(['b']);
  });
});

describe('class and level text', () => {
  const rs = (levelDefault) => ({
    attributes: [{ key: 'str', label: 'Strength' }],
    character_wizard: {
      steps: [{
        id: 'a',
        label: 'A',
        fields: [
          { kind: 'text', id: 'class_level', label: 'Class', append_field: 'level' },
          { kind: 'number', id: 'level', label: 'Level', default: levelDefault },
        ],
      }],
    },
  });

  it('never writes "null" when the level is blank', () => {
    expect(buildCharacterFromWizardData({ class_level: 'Ranger', level: null }, rs(undefined)).class_level)
      .toBe('Ranger');
  });

  it('leaves text that already has a number alone', () => {
    expect(buildCharacterFromWizardData({ class_level: 'Fighter 3', level: 3 }, rs(1)).class_level)
      .toBe('Fighter 3');
    expect(buildCharacterFromWizardData({ class_level: 'Fighter 3 / Wizard 2', level: 5 }, rs(1)).class_level)
      .toBe('Fighter 3 / Wizard 2');
  });

  it('still joins a plain class with the level', () => {
    expect(buildCharacterFromWizardData({ class_level: 'Ranger', level: 3 }, rs(1)).class_level)
      .toBe('Ranger 3');
  });
});
