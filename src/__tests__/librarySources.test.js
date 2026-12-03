import { describe, it, expect, vi } from 'vitest';
import {
  createBundledSource,
  createPersonalSource,
  createRulesetTemplatesSource,
  getLibrarySources,
  filterEntries,
} from '../library/sources.js';
import { LIBRARY_KIND } from '../utils/constants.js';
import dnd5e from '../content/rulesets/dnd5e.json' with { type: 'json' };

const BUNDLE = [
  { id: 'c-1', kind: LIBRARY_KIND.NPC, name: 'Town Guard', data: {} },
  { id: 'c-2', kind: LIBRARY_KIND.ITEM, name: 'Torch', data: {} },
];

describe('createBundledSource', () => {
  it('is read-only and filters by kind', async () => {
    const src = createBundledSource('community', 'Community', async () => BUNDLE);
    expect(src.writable).toBe(false);
    const npcs = await src.listEntries(LIBRARY_KIND.NPC);
    expect(npcs.map((e) => e.name)).toEqual(['Town Guard']);
    expect(await src.getEntry('c-2')).toMatchObject({ name: 'Torch' });
  });

  it('returns all entries when no kind is given', async () => {
    const src = createBundledSource('community', 'Community', async () => BUNDLE);
    expect(await src.listEntries()).toHaveLength(2);
  });
});

describe('createPersonalSource', () => {
  it('is writable and delegates to the manager', async () => {
    const mgr = {
      listEntries: vi.fn(async () => [BUNDLE[0]]),
      saveEntry: vi.fn(async () => 'lib-9'),
      deleteEntry: vi.fn(async () => {}),
      renameEntry: vi.fn(async () => {}),
    };
    const src = createPersonalSource(mgr);
    expect(src.writable).toBe(true);
    await src.listEntries(LIBRARY_KIND.NPC);
    expect(mgr.listEntries).toHaveBeenCalledWith(LIBRARY_KIND.NPC);
    await src.saveEntry({ kind: 'item', name: 'X', data: {} });
    expect(mgr.saveEntry).toHaveBeenCalled();
    await src.deleteEntry('lib-1');
    expect(mgr.deleteEntry).toHaveBeenCalledWith('lib-1');
    await src.renameEntry('lib-1', 'Y');
    expect(mgr.renameEntry).toHaveBeenCalledWith('lib-1', 'Y');
  });
});

describe('getLibrarySources', () => {
  it('lists the personal source first, then community', () => {
    const sources = getLibrarySources({ listEntries: async () => [] });
    expect(sources.map((s) => s.id)).toEqual(['personal', 'community']);
    expect(sources[0].writable).toBe(true);
    expect(sources[1].writable).toBe(false);
  });

  it('includes ruleset templates when campaign settings are provided', async () => {
    const sources = getLibrarySources(
      { listEntries: async () => [] },
      { system: 'dnd5e', systemConfig: dnd5e, character_templates: [{ name: 'Old Fighter', hp_max: 24 }] },
    );
    expect(sources.map((s) => s.id)).toEqual(['personal', 'templates', 'community']);
    const entries = await sources[1].listEntries();
    expect(entries.some((e) => e.kind === LIBRARY_KIND.NPC && e.name === 'Goblin' && e.system === 'dnd5e')).toBe(true);
    expect(entries.some((e) => e.kind === LIBRARY_KIND.CHARACTER && e.name === 'Old Fighter')).toBe(true);
  });

  it('omits the personal source when no library manager is available', () => {
    const sources = getLibrarySources(null, { system: 'dnd5e', systemConfig: dnd5e });
    expect(sources.map((s) => s.id)).toEqual(['templates', 'community']);
  });
});

describe('createRulesetTemplatesSource', () => {
  it('tags bundled ruleset NPC templates with their system slug', async () => {
    const src = createRulesetTemplatesSource({ system: 'dnd5e', systemConfig: dnd5e });
    expect(src.writable).toBe(false);
    const npcs = await src.listEntries(LIBRARY_KIND.NPC);
    const goblin = npcs.find((e) => e.name === 'Goblin');
    expect(goblin).toMatchObject({ kind: LIBRARY_KIND.NPC, name: 'Goblin', system: 'dnd5e' });
    expect(goblin.data).toMatchObject({ name: 'Goblin', hp_max: 7, ac: 15 });
  });
});

describe('filterEntries', () => {
  it('matches by case-insensitive name substring', () => {
    expect(filterEntries(BUNDLE, 'torch').map((e) => e.name)).toEqual(['Torch']);
    expect(filterEntries(BUNDLE, '')).toHaveLength(2);
  });
});
