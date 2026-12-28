/** What a name card tells, by who looks at it. The ruleset names the harm, the defence and the stats. */
import { conditionLabel, defenceLabel } from '../../state/rulesets.js';
import { sheetOf } from '../../map/actions/harm-models.js';
import { tokenWhere } from '../../map/token-cycle.js';
import { isTokenHpVisible } from '../../utils/token-visibility.js';
import { DISPOSITIONS, ENTITY_TYPES } from '../../utils/constants.js';
import { resolveStatValue } from '../character-sheet-sections/display.js';
import { harmSummary } from '../harm-summary.js';
import { cardPiles } from './cards.js';
import { harmOf, seatEntity, seatSections } from './seat.js';

const NO_VALUE = '-';

function harmFields(ruleset, { entry, token, entity }) {
  const hp = entry?.hp_max != null ? entry : null;
  if (hp) return { label: 'HP', text: `${hp.hp_current ?? '?'}/${hp.hp_max}`, ratio: hp.hp_max > 0 ? (hp.hp_current ?? 0) / hp.hp_max : 0 };
  const drawn = entry && token ? harmSummary(ruleset, token) : null;
  if (drawn) return { label: '', text: drawn, ratio: null };
  const track = entity && harmOf(ruleset, entity);
  if (!track) return null;
  const isHp = entity.hp_max != null && track.max === entity.hp_max;
  return { label: track.label, text: `${track.value}/${track.max}`, ratio: isHp ? track.value / track.max : null };
}

function defenceFields(ruleset, token, entity) {
  const label = defenceLabel(ruleset);
  const key = ruleset?.combat?.defenseKey ?? 'ac';
  const value = token?.[key] ?? entity?.[key];
  return label === null || value == null ? null : { label, value };
}

/** The first plain numbers of the sheet, without the defence, which has its own place. */
function statFields(ui, ruleset, entity, defence) {
  return seatSections(ruleset, entity).stats.flatMap((grid) => grid.stats)
    .filter((stat) => stat.label !== defence?.label)
    .map((stat) => ({ label: stat.label, value: resolveStatValue(ui, entity, stat) }))
    .filter(({ value }) => value !== NO_VALUE);
}

/**
 * @param {any} ui
 * @param {{ entry?: any, token?: any, entity?: any }} who an entry of the turn order, or a character outside a fight
 */
export function cardFields(ui, { entry = null, token = null, entity = sheetOf(ui.state, token) }) {
  const { state } = ui;
  const ruleset = state.settings?.systemConfig;
  const isGM = state.isGM();
  const isNpc = entity?.type === ENTITY_TYPES.NPC;
  const known = token ? isTokenHpVisible(state, token, isGM) : isGM || !entry;
  const player = entity?.player_user_id || entity?.claimed_by_user_id;
  const runByPlayer = player && player !== state.widgetManager?.userId;
  const mine = isGM ? null : seatEntity(state);
  const offMap = !!entity && !entry && !token && !isNpc && !!state.activeMapId;
  const isOwn = mine && mine.id === entity?.id;
  const onOpenMap = token && token.map_id === state.map?.id && (isGM || state.isTokenVisibleToPlayer?.(token) !== false);
  const defence = known ? defenceFields(ruleset, token, entity) : null;
  return {
    entity,
    // A player with a character sees their own card large, whoever has the turn. Null leaves that to the turn.
    isOwn,
    name: entry?.name || entity?.name || 'Unnamed character',
    foe: (token?.disposition || entry?.side) === DISPOSITIONS.HOSTILE,
    line: known && entity ? (isNpc ? entity.creature_type : entity.class_level) || '' : '',
    // A character without a token: the GM gets a button, and its player reads who has it.
    canPlace: offMap && isGM,
    waiting: offMap && isOwn ? 'Your GM puts you on the map' : '',
    // For the screen reader. Sighted players see it on the map.
    place: onOpenMap ? tokenWhere(state, token) : '',
    conditions: (token?.conditions ?? []).map((c) => conditionLabel(ruleset, c)),
    harm: known ? harmFields(ruleset, { entry, token, entity }) : null,
    defence,
    stats: known && entity ? statFields(ui, ruleset, entity, defence) : [],
    canOpen: !!entity && (isGM || !isNpc),
    canAct: !!entity && !runByPlayer && !!state.canEditEntity?.(entity),
  };
}

const SHOWN = 2;

/** The pinned cards, or the first attacks, or what the first pile holds in a game without attacks. */
export function turnActions(state, entity, pins) {
  const piles = cardPiles(state, entity);
  const all = piles.flatMap((p) => p.cards);
  const pinned = all.filter((c) => pins.includes(c.id));
  const attacks = all.filter((c) => c.source === 'character_actions');
  return [pinned, attacks, piles[0]?.cards ?? []].find((cards) => cards.length > 0)?.slice(0, SHOWN) ?? [];
}
