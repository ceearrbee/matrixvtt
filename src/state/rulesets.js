/**
 * Built-in ruleset registry.
 *
 * Loads JSON files from `src/content/rulesets/` and returns them keyed by
 * slug. Every ruleset conforms to `docs/RULESET-SPEC.md`; no legacy
 * preset fields remain in the codebase.
 *
 * Users can also import `.vttruleset.json` files at runtime - those go
 * through `validateRuleset` on upload and land directly in
 * `settings.systemConfig` without touching this registry.
 */

// `with { type: 'json' }` is the standardized import attribute - required by
// Node >= 20 when this module is loaded outside Vite (e.g. the docs:generate
// script). Vite / Vitest accept it transparently.
import dnd5e from '../content/rulesets/dnd5e.json' with { type: 'json' };
import fate from '../content/rulesets/fate.json' with { type: 'json' };
import gurps from '../content/rulesets/gurps.json' with { type: 'json' };
import ose from '../content/rulesets/ose.json' with { type: 'json' };
import pbta from '../content/rulesets/pbta.json' with { type: 'json' };
import wod from '../content/rulesets/wod.json' with { type: 'json' };
import opend6 from '../content/rulesets/opend6.json' with { type: 'json' };
import risus from '../content/rulesets/risus.json' with { type: 'json' };
import savageWorlds from '../content/rulesets/savage-worlds.json' with { type: 'json' };
import { hasCompendium } from '../content/compendium/index.js';

// The ruleset a new campaign gets when nobody picks one. Declared here
// so the picker, the room-creation fallback and initBlankCampaign all
// read the same slug.
export const DEFAULT_RULESET_SLUG = 'dnd5e';

/**
 * One line for the system picker: what content the ruleset actually
 * ships, so a GM learns it before committing rather than after. Read
 * from the ruleset file and the compendium registry, so a newly added
 * ruleset gets a correct line without touching the picker.
 *
 * Conditions are deliberately not counted: every ruleset declares a
 * vocabulary, so naming it would tell the GM nothing about which
 * system gives them material and which asks them to supply it.
 */
export function describeRulesetContent(slug, preset) {
  const parts = [];
  if (hasCompendium(slug)) parts.push('a browsable compendium of spells, monsters and items');
  if (preset?.classes?.length) parts.push('classes');
  if (preset?.skills?.length) parts.push('skills');
  if (parts.length === 0) {
    return 'Dice mechanics and sheet layouts only - this system has no open content licence, so bring your own material.';
  }
  const last = parts.pop();
  const list = parts.length ? `${parts.join(', ')} and ${last}` : last;
  return `Ships ${list}. You add your own content on top.`;
}

/**
 * The name a player reads for a ruleset slug. A slug with no bundled
 * ruleset (a custom import) shows as itself; a room with no system
 * shows as Generic.
 * @param {string | null | undefined} slug
 */
export function rulesetDisplayName(slug) {
  const name = slug ? getGameSystemPresets()[slug]?.meta?.name : null;
  if (name) return name;
  return slug && slug !== 'generic' ? slug : 'Generic';
}

export function getGameSystemPresets() {
  return {
    dnd5e,
    fate,
    gurps,
    ose,
    pbta,
    wod,
    opend6,
    risus,
    savage_worlds: savageWorlds,
  };
}

/**
 * The sheet section of the track damage lands on, from the ruleset's harm
 * model. Null for systems with no such section (stress, wounds).
 *
 * @param {any} systemConfig the hydrated active ruleset
 */
export function harmTrack(systemConfig) {
  const harm = systemConfig?.harm_model;
  const trackId = harm?.type === 'pool' ? harm.track_key : harm?.tracks?.[0];
  const sections = systemConfig?.character_sheet?.sections ?? [];
  return sections.find((s) => s.kind === 'resource_track' && s.id === trackId) ?? null;
}

/**
 * The numbers of a pool kept off hp_current (Body Points, Harm) that a sheet
 * holds, under the field names the token bar reads. Empty when hit points apply.
 *
 * @param {any} systemConfig the hydrated active ruleset
 * @param {any} source a sheet or template that carries the pool
 */
export function poolFields(systemConfig, source) {
  if (systemConfig?.harm_model?.type !== 'pool') return {};
  const track = harmTrack(systemConfig);
  if (!track?.current_field || track.current_field === 'hp_current') return {};
  const held = [track.current_field, track.max_field].filter((field) => Number.isFinite(source?.[field]));
  return Object.fromEntries(held.map((field) => [field, source[field]]));
}

/**
 * The name of the track damage lands on ("HP", "Body Points", "Harm").
 * Systems with no such section and a missing ruleset read as "HP".
 *
 * @param {any} systemConfig the hydrated active ruleset
 */
export function hitPointsLabel(systemConfig) {
  return harmTrack(systemConfig)?.label || 'HP';
}

/** What this system calls the number an attack must beat, or null where it has none. */
export function defenceLabel(systemConfig) {
  const { defenseKey = 'ac', defenseLabel } = systemConfig?.combat ?? {};
  return defenseKey === null ? null : defenseLabel ?? defenseKey.toUpperCase();
}

/**
 * How this system sees: the bright share of a light's radius, and the name and
 * tint of sight in the dark. A share of 1 means the edge of a light is hard.
 *
 * @param {any} systemConfig the hydrated active ruleset
 */
export function sightRules(systemConfig) {
  const { bright_share: brightShare = 1, darkvision = {} } = systemConfig?.vision ?? {};
  return { brightShare, darkLabel: darkvision.label ?? 'Darkvision', darkTint: darkvision.tint ?? 0.45 };
}

/**
 * The conditions the active system recognises.
 *
 * Rulebook content, so it lives in the ruleset rather than in a util:
 * Shaken belongs to Savage Worlds, health levels belong to World of
 * Darkness, and neither should reach the other's table. A system that
 * declares none simply offers none, and a condition typed by hand
 * still renders from its own name.
 *
 * @param {any} systemConfig the hydrated active ruleset
 * @returns {{key: string, label: string, abbr: string, description?: string, level_field?: string, max_level?: number}[]}
 */
export function getConditions(systemConfig) {
  const declared = systemConfig?.conditions;
  return Array.isArray(declared) ? declared : [];
}

function findCondition(systemConfig, key) {
  return getConditions(systemConfig).find((c) => c.key === key) ?? null;
}

/** Full name, for an accessible name or a tooltip. */
export function conditionLabel(systemConfig, key) {
  return findCondition(systemConfig, key)?.label ?? String(key);
}

/** One or two characters, for a token pill or a dense row. */
export function conditionAbbr(systemConfig, key) {
  const found = findCondition(systemConfig, key);
  if (found) return found.abbr;
  return String(key).charAt(0).toUpperCase();
}

/** Token badge text: `E3` for a condition with a level, otherwise its abbreviation. */
export function conditionBadge(systemConfig, token, key) {
  const abbr = conditionAbbr(systemConfig, key);
  const level = token[findCondition(systemConfig, key)?.level_field];
  return level > 0 ? `${abbr.charAt(0)}${level}` : abbr;
}
