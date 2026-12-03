/**
 * Legacy character templates persisted at settings.character_templates (or
 * settings.systemConfig.character_templates) stay readable and surface in
 * the unified Library browser without a separate template store.
 */
import { describe, it, expect } from 'vitest';
import { getCharacterTemplates } from '../ui/character-templates.js';
import { createRulesetTemplatesSource } from '../library/sources.js';
import { LIBRARY_KIND } from '../utils/constants.js';

const TPL = { name: 'Skirmisher', attributes: { dexterity: 14 }, hp_max: 18 };

describe('getCharacterTemplates', () => {
  it('reads the top-level key', () => {
    expect(getCharacterTemplates({ character_templates: [TPL] })).toEqual([TPL]);
  });

  it('falls back to the legacy systemConfig location', () => {
    expect(getCharacterTemplates({ systemConfig: { character_templates: [TPL] } })).toEqual([TPL]);
  });

  it('prefers the top-level key over the legacy one', () => {
    const settings = {
      character_templates: [TPL],
      systemConfig: { character_templates: [{ name: 'stale' }] },
    };
    expect(getCharacterTemplates(settings)).toEqual([TPL]);
  });

  it('returns [] for empty settings', () => {
    expect(getCharacterTemplates({})).toEqual([]);
    expect(getCharacterTemplates(undefined)).toEqual([]);
  });
});

describe('legacy character templates in unified Library', () => {
  it('surfaces settings.character_templates as insertable character library entries', async () => {
    const src = createRulesetTemplatesSource({ system: 'dnd5e', character_templates: [TPL] });
    const chars = await src.listEntries(LIBRARY_KIND.CHARACTER);
    expect(chars).toHaveLength(1);
    expect(chars[0]).toMatchObject({
      kind: LIBRARY_KIND.CHARACTER,
      name: 'Skirmisher',
      data: { name: 'Skirmisher', attributes: { dexterity: 14 }, hp_max: 18 },
    });
    expect(chars[0].system).toBeUndefined();
  });

  it('surfaces legacy systemConfig.character_templates entries as well', async () => {
    const src = createRulesetTemplatesSource({ systemConfig: { character_templates: [TPL] } });
    const chars = await src.listEntries(LIBRARY_KIND.CHARACTER);
    expect(chars.map((c) => c.name)).toEqual(['Skirmisher']);
  });
});
