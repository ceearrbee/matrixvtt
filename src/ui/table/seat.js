/** What your place shows: whose sheet lies there, its parts, and who has the turn. */
import { isCombatEntryVisible } from '../combat/combat-visibility.js';
import { splitLightSections } from '../sheet-light-mode.js';
import { tokenForSheet } from '../act-as.js';
import { roomHasCampaign } from '../next-steps.js';
import { DEFAULT_ACTION_ECONOMY, ENTITY_TYPES } from '../../utils/constants.js';

// The player's last own character, so selecting a foe or the bare map does not
// swap the seat to their first one. Keyed by state, so each state starts fresh.
const lastOwn = new WeakMap();

/**
 * The GM sees the selected creature or character. A player keeps their own
 * sheet whatever is selected on the map.
 */
export function seatEntity(state) {
  const current = state.getCurrentCharacter();
  if (state.isGM()) {
    const token = state.tokens.get(state.selectedToken);
    return current ?? state.npcs.get(token?.sheet_id ?? state.selectedNPCId) ?? null;
  }
  const mine = [...state.characters.values()].filter((c) => state.canEditEntity(c));
  const picked = mine.find((c) => c === current);
  if (picked) lastOwn.set(state, picked.id);
  return picked ?? mine.find((c) => c.id === lastOwn.get(state)) ?? mine[0] ?? null;
}

/** A player without a character picks one from cards, unless they chose to watch. */
export const isPicking = (state, entity, watching) => !entity && !watching && !state.isGM() && roomHasCampaign(state);

export function seatToken(state, entity) {
  if (!entity) return null;
  const selected = state.tokens.get(state.selectedToken);
  if (selected?.sheet_id === entity.id) return selected;
  return tokenForSheet(state, entity.id);
}

const ACTION_KINDS = ['play_actions', 'action_list', 'actions'];
const TRACK_KINDS = ['resource_track', 'box_track', 'stress_boxes', 'wounds'];

/**
 * A ruleset's sheet, sorted for the seat. A ruleset that flags no section
 * `light` gives its tracks.
 */
export function seatSections(ruleset, entity) {
  const isNpc = entity?.type === ENTITY_TYPES.NPC;
  const all = (isNpc && ruleset?.npc_sheet?.sections) || ruleset?.character_sheet?.sections || [];
  const light = splitLightSections(all)?.light
    ?? all.filter((s) => [...ACTION_KINDS, ...TRACK_KINDS, 'attributes'].includes(s.kind));
  const grid = all.find((s) => s.kind === 'stat_grid' && !s.label);
  return {
    tracks: light.filter((s) => ![...ACTION_KINDS, 'attributes', 'stat_grid'].includes(s.kind)),
    stats: grid ? [{ ...grid, stats: (grid.stats ?? []).slice(0, 3) }] : [],
    pools: all.filter((s) => s.kind === 'resource_pool'),
    hasAttributes: light.some((s) => s.kind === 'attributes'),
  };
}

const ticked = (boxes) => (Array.isArray(boxes) ? boxes.filter(Boolean).length : 0);

const TRACK_READERS = {
  resource_track: (s, e) => ({ value: e[s.current_field ?? 'hp_current'] ?? 0, max: e[s.max_field ?? 'hp_max'] ?? 0 }),
  wounds: (s, e) => (s.field ? { value: e[s.field] ?? 0, max: e[s.max_field] ?? 0 } : null),
  box_track: (s, e) => (s.tracks ? {
    value: s.tracks.reduce((n, t) => n + ticked(e[s.field]?.[t.name]), 0),
    max: s.tracks.reduce((n, t) => n + t.capacities.length, 0),
  } : null),
};

/** The first harm track of a sheet as two numbers, or null when none reads that way. */
export function trackSummary(sections, entity) {
  for (const section of sections) {
    const read = TRACK_READERS[section.kind]?.(section, entity);
    if (read) return { label: section.label ?? 'HP', ...read };
  }
  return null;
}

/** The first harm track of a sheet, or plain hit points where its ruleset's sheet draws none. */
export function harmOf(ruleset, entity) {
  const found = trackSummary(seatSections(ruleset, entity).tracks, entity);
  if (found?.max) return found;
  return entity.hp_max != null ? { label: 'HP', value: entity.hp_current ?? '?', max: entity.hp_max } : null;
}

/**
 * Who has the turn, as far as this viewer may know.
 * @returns {{ name: string | null, mine: boolean, canEnd: boolean } | null} null outside a fight
 */
export function turnHolder(state, initiative, isMyTurn) {
  const entry = initiative?.active ? initiative.order?.[initiative.current_index] : null;
  if (!entry) return null;
  const isGM = state.isGM();
  const seen = isCombatEntryVisible(state, entry, isGM);
  const owner = state.tokens.get(entry.token_id)?.owner_user_id;
  const gmRuns = isGM && (!owner || owner === state.widgetManager?.userId);
  return { name: seen ? entry.name || 'Unnamed' : null, mine: isGM ? gmRuns : isMyTurn, canEnd: isMyTurn || isGM };
}

/** One bead per action in the turn. A player off turn sees what their own token has left. */
export function turnBeads(state, initiative, canEnd) {
  if (!initiative?.active) return [];
  const me = state.widgetManager?.userId;
  const entry = canEnd
    ? initiative.order?.[initiative.current_index]
    : initiative.order?.find((e) => me && state.tokens.get(e.token_id)?.owner_user_id === me);
  if (!entry) return [];
  const slots = state.settings?.systemConfig?.action_economy ?? DEFAULT_ACTION_ECONOMY;
  return slots.map(({ key, title }) => ({ key, title, spent: entry[key] === true }));
}
