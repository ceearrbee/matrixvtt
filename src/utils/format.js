/**
 * Pure display-value formatting helpers.
 */
import { DEFAULTS } from './constants.js';

/**
 * HP as a percentage clamped to 0..100.
 */
export function getHPPercentage(entity) {
  if (!entity || !entity.hp_max || entity.hp_max <= 0) return 0;
  const current = entity.hp_current ?? 0;
  return Math.max(0, Math.min(100, (current / entity.hp_max) * 100));
}

const ZONE_CSS_COLORS = {
  healthy: 'var(--color-text-success)',
  wounded: 'var(--color-text-warning)',
  critical: 'var(--color-text-danger)',
};

/**
 * Presentation-only HP breakpoints from DEFAULTS.HP_ZONES. Game-system
 * thresholds such as D&D's bloodied belong in the ruleset.
 */
export function hpZoneForRatio(ratio) {
  if (ratio > DEFAULTS.HP_ZONES.HEALTHY) return 'healthy';
  if (ratio >= DEFAULTS.HP_ZONES.WOUNDED) return 'wounded';
  return 'critical';
}

export function getHPColor(percentage) {
  return ZONE_CSS_COLORS[hpZoneForRatio(percentage / 100)];
}

export function getHPZone(entity) {
  if (!entity || !entity.hp_max || entity.hp_max <= 0) return 'unknown';
  return hpZoneForRatio((entity.hp_current ?? 0) / entity.hp_max);
}

/** "Pip Harker, lookout" reads "Pip Harker"; the part after the comma is a role. */
export function shortName(name) {
  const text = String(name ?? '').trim();
  return text.split(',')[0].trim() || text;
}

/** First letters of the first two words; a single word keeps its first two letters. */
export function initialsOf(name) {
  const words = shortName(name).split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const letters = words.length === 1 ? [...words[0]].slice(0, 2) : [[...words[0]][0], [...words[1]][0]];
  return letters.join('').toUpperCase();
}

const EVENT_KIND_LABELS = {
  'com.vtt.npc': 'NPC',
  'com.vtt.speak_as_token': 'speaker state',
  'com.vtt.damage_event': 'damage log',
  'com.vtt.library_entry': 'library entry',
};

/**
 * Convert an internal Matrix/VTT event type (e.g. `com.vtt.token`) into a
 * plain human-readable noun for error diagnostics.
 */
export function formatEntityTypeLabel(type) {
  if (!type) return 'item';
  if (EVENT_KIND_LABELS[type]) return EVENT_KIND_LABELS[type];
  return String(type).replace(/^com\.vtt\./, '').replace(/_/g, ' ');
}

