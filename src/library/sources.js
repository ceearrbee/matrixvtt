/**
 * Library source abstraction. The browser UI iterates an array of sources
 * so new backends (bundled JSON, a personal room, later public community
 * rooms) plug in without UI changes.
 *
 * Source shape:
 *   { id, label, writable, listEntries(kind?), getEntry(id) }
 * Writable sources also expose saveEntry / deleteEntry / renameEntry.
 */

import { buildSearchIndex } from '../content/compendium/search-index.js';
import { loadCommunityLibrary } from '../content/library/index.js';
import { getGameSystemPresets } from '../state/rulesets.js';
import { getCharacterTemplates } from '../ui/character-templates.js';
import { ENTITY_TYPES, LIBRARY_KIND } from '../utils/constants.js';

/** Filter entries by a case-insensitive name substring. */
export function filterEntries(entries, text) {
  return buildSearchIndex(entries).searchByName(text);
}

/** A read-only source backed by a lazily loaded list of entries. */
export function createBundledSource(id, label, load) {
  let cache = null;
  const all = async () => (cache ??= await load());
  return {
    id,
    label,
    writable: false,
    async listEntries(kind = null) {
      const entries = await all();
      return kind ? entries.filter((e) => e.kind === kind) : entries;
    },
    async getEntry(entryId) {
      return (await all()).find((e) => e.id === entryId) ?? null;
    },
  };
}

/** A writable source backed by the user's personal library room. */
export function createPersonalSource(libraryManager) {
  return {
    id: 'personal',
    label: 'My library',
    writable: true,
    listEntries: (kind = null) => libraryManager.listEntries(kind),
    async getEntry(entryId) {
      const entries = await libraryManager.listEntries();
      return entries.find((e) => e.id === entryId) ?? null;
    },
    saveEntry: (entry) => libraryManager.saveEntry(entry),
    deleteEntry: (id) => libraryManager.deleteEntry(id),
    renameEntry: (id, name) => libraryManager.renameEntry(id, name),
  };
}

function slugifyTemplate(name, index) {
  const slug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || `tpl-${index}`;
}

/** Resolve a display label for a ruleset slug. */
export function formatRulesetLabel(system, systemConfig = null) {
  if (!system) return '';
  if (systemConfig?.meta?.name && systemConfig?.id === system) return systemConfig.meta.name;
  const presets = getGameSystemPresets();
  if (presets[system]?.meta?.name) return presets[system].meta.name;
  if (systemConfig?.meta?.name && !presets[system]) return systemConfig.meta.name;
  return system;
}

function buildNpcTemplateEntry(tmpl, system, index) {
  const name = tmpl?.name || `NPC ${index + 1}`;
  return {
    id: `ruleset-${system || 'custom'}-${slugifyTemplate(name, index)}-${index}`,
    kind: LIBRARY_KIND.NPC,
    name,
    ...(system ? { system } : {}),
    data: {
      type: ENTITY_TYPES.NPC,
      name,
      cr: tmpl.cr != null ? String(tmpl.cr) : '',
      size_category: tmpl.size_category || 'Medium',
      hp_max: tmpl.hp_max,
      hp_current: tmpl.hp_max,
      ac: tmpl.ac,
      speed: tmpl.speed,
      attributes: tmpl.attributes ? { ...tmpl.attributes } : {},
      actions: Array.isArray(tmpl.actions) ? tmpl.actions.map((a) => ({ ...a })) : [],
      is_hidden: false,
      notes: tmpl.notes || '',
    },
    updated_at: 0,
  };
}

function buildLegacyCharEntry(tmpl, index) {
  const name = tmpl?.name || `Character ${index + 1}`;
  return {
    id: `legacy-char-${slugifyTemplate(name, index)}-${index}`,
    kind: LIBRARY_KIND.CHARACTER,
    name,
    ...(tmpl?.system ? { system: tmpl.system } : {}),
    data: {
      type: ENTITY_TYPES.PC,
      ...tmpl,
      name,
      ...(tmpl?.hp_max != null && tmpl?.hp_current == null ? { hp_current: tmpl.hp_max } : {}),
    },
    updated_at: 0,
  };
}

/**
 * Read-only source exposing bundled ruleset NPC templates and any legacy
 * character templates saved under `settings.character_templates`.
 * @param {any} settings
 */
export function createRulesetTemplatesSource(settings = null) {
  return createBundledSource('templates', 'Templates', async () => {
    const entries = [];
    const presets = getGameSystemPresets();
    const activeSystem = settings?.system || '';
    const activeTemplates = settings?.systemConfig?.npc?.templates;

    for (const [slug, preset] of Object.entries(presets)) {
      const list = activeSystem === slug && Array.isArray(activeTemplates)
        ? activeTemplates
        : (/** @type {any} */ (preset)?.npc?.templates ?? []);
      list.forEach((tmpl, idx) => entries.push(buildNpcTemplateEntry(tmpl, slug, idx)));
    }

    if (!presets[activeSystem] && Array.isArray(activeTemplates)) {
      activeTemplates.forEach((tmpl, idx) => entries.push(buildNpcTemplateEntry(tmpl, activeSystem, idx)));
    }

    getCharacterTemplates(settings).forEach((tmpl, idx) => {
      entries.push(buildLegacyCharEntry(tmpl, idx));
    });

    return entries;
  });
}

/**
 * Build the ordered source list for the browser. When campaign settings
 * are provided, bundled ruleset templates and legacy persisted templates
 * are surfaced alongside personal and community entries.
 * @param {import('./LibraryManager.js').LibraryManager | null} libraryManager
 * @param {any} [settings]
 */
export function getLibrarySources(libraryManager, settings = undefined) {
  const sources = [];
  if (libraryManager) sources.push(createPersonalSource(libraryManager));
  if (settings !== undefined) sources.push(createRulesetTemplatesSource(settings));
  sources.push(createBundledSource('community', 'Community', loadCommunityLibrary));
  return sources;
}
