/** `rest_label` is optional: a ruleset that declares it gets a Rest button on the sheet, one that omits it gets none. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { validateRuleset } from '../engine/validateRuleset.js';
import { chaptersFor } from '../ui/table/guide/guide-topics.js';

vi.mock('../ui/CharacterSwitcher.jsx', () => ({ CharacterSwitcher: () => null }));
vi.mock('../ui/ActAsButton.jsx', () => ({ ActAsButton: () => null }));
vi.mock('../ui/SaveToLibraryButton.jsx', () => ({ SaveToLibraryButton: () => null }));
vi.mock('../ui/TokenHistory.jsx', () => ({ TokenHistory: () => null }));
vi.mock('../ui/sheet-light-mode.js', async (importOriginal) => ({ ...(await importOriginal()), renderSheetBody: () => [] }));

const { CharacterSheet } = await import('../ui/CharacterSheet.jsx');

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const ARIA = { id: 'c-1', name: 'Aria', hp_current: 3, hp_max: 12 };

function sheet({ system = 'dnd5e', isGM = false, canEdit = true, restLabel } = {}) {
  const systemConfig = { ...ruleset(system) };
  if (restLabel === null) delete systemConfig.rest_label;
  else if (restLabel) systemConfig.rest_label = restLabel;
  const ui = /** @type {any} */ ({
    applyRest: vi.fn(),
    widgetManager: { userId: '@me:m' },
    state: {
      isGM: () => isGM, canEditEntity: () => canEdit, getCurrentCharacter: () => ARIA, hasTokenForSheet: () => true,
      settings: { systemConfig }, roomMembers: [],
    },
  });
  return { ui, ...render(h(CharacterSheet, { ui })) };
}

afterEach(cleanup);

describe('Rest button', () => {
  it('carries the ruleset label and runs the rest', () => {
    const { ui, getByRole } = sheet();
    fireEvent.click(getByRole('button', { name: 'Long rest' }));
    expect(ui.applyRest).toHaveBeenCalledTimes(1);
  });

  it('uses another ruleset’s own name for it', () => {
    expect(sheet({ system: 'fate' }).getByRole('button', { name: 'End of scene' })).toBeTruthy();
  });

  it('is absent when the ruleset declares no rest_label', () => {
    const { queryByRole } = sheet({ system: 'gurps' });
    expect(queryByRole('button', { name: /rest/i })).toBeNull();
    expect(queryByRole('button', { name: 'Long rest' })).toBeNull();
  });

  it('is absent when the key is removed from a ruleset that had it', () => {
    expect(sheet({ restLabel: null }).queryByRole('button', { name: /rest/i })).toBeNull();
  });

  it('is there for a GM, and absent for someone who cannot edit the character', () => {
    expect(sheet({ isGM: true }).getByRole('button', { name: 'Long rest' })).toBeTruthy();
    cleanup();
    expect(sheet({ canEdit: false }).queryByRole('button', { name: 'Long rest' })).toBeNull();
  });
});

describe('rest_label in the validator', () => {
  const errorsFor = (rest_label) => validateRuleset({ ...ruleset('gurps'), rest_label }).errors;

  it('is optional', () => {
    expect(errorsFor(undefined)).toEqual([]);
  });

  it('accepts a name', () => {
    expect(errorsFor('Long rest')).toEqual([]);
  });

  it.each([[''], [3], [{}], [null]])('rejects %o', (value) => {
    expect(errorsFor(value)).toContain('rest_label must be a non-empty string');
  });
});

describe('bundled rulesets', () => {
  it.each([['dnd5e', 'Long rest'], ['fate', 'End of scene']])('%s names its rest %s', (name, label) => {
    expect(ruleset(name).rest_label).toBe(label);
  });

  it.each(['gurps', 'ose', 'pbta', 'risus', 'savage-worlds', 'wod', 'opend6'])('%s declares no rest', (name) => {
    expect(ruleset(name)).not.toHaveProperty('rest_label');
  });
});

describe('guide', () => {
  const hasRestTopic = (name) => chaptersFor({ isGM: false, system: name, ruleset: ruleset(name) }).flatMap((c) => c.topics).some((t) => t.id === 'rest');

  it('explains Rest only where the ruleset has one', () => {
    expect(hasRestTopic('dnd5e')).toBe(true);
    expect(hasRestTopic('fate')).toBe(true);
    expect(hasRestTopic('gurps')).toBe(false);
  });
});
