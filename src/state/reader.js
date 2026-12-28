
import { usesLeftKey } from './action-uses.js';
import { DEFAULT_ACTION_ECONOMY, PAGE_VISIBILITY } from '../utils/constants.js';
import { FOG_MODES } from '../utils/ui-constants.js';
import { activeMapIdSignal, fogSignal } from './signals.js';

// GM authority is the Matrix power level, never settings.gm_user_ids - the
// roster lives in the shared Yjs doc, which any room member can rewrite.
export const GM_POWER_LEVEL = 50;

/**
 * A user's level in an m.room.power_levels content: `users[userId]`, else
 * `users_default`, else 0. Power levels that have not arrived (null) and an
 * unknown user both count as level 0, so nobody is a GM until the room says so.
 */
export function powerLevelOf(powerLevels, userId) {
  if (!powerLevels || !userId) return 0;
  const users = powerLevels.users;
  if (users && typeof users[userId] === 'number') return users[userId];
  return typeof powerLevels.users_default === 'number' ? powerLevels.users_default : 0;
}

export function isGmLevel(powerLevels, userId) {
  return powerLevelOf(powerLevels, userId) >= GM_POWER_LEVEL;
}

export function isGM(sm) {
  return isGmLevel(sm.powerLevels, sm.widgetManager?.userId);
}

export function getGmUserIds(sm) {
  const users = sm.powerLevels?.users ?? {};
  const myId = sm.widgetManager?.userId;
  return Object.keys(users).filter((id) => id !== myId && isGmLevel(sm.powerLevels, id));
}

export function getAllGmUserIds(sm) {
  const users = sm?.powerLevels?.users ?? {};
  const members = sm?.roomMembers ?? [];
  const ids = new Set(Object.keys(users).filter((id) => isGmLevel(sm.powerLevels, id)));
  for (const m of members) {
    if (m?.userId && isGmLevel(sm?.powerLevels, m.userId)) ids.add(m.userId);
  }
  return Array.from(ids);
}

export function getMyPowerLevel(sm) {
  return powerLevelOf(sm.powerLevels, sm.widgetManager?.userId);
}

/**
 * True when the user has enough power to send the given state event type:
 * `events[type]`, else `state_default` (50 when absent, per the spec).
 * If sm.powerLevels has not been populated yet, defaults to allowing the
 * write - the homeserver remains the authoritative gate, and forbidding
 * locally before the PL state arrives would block the GM's own first writes.
 */
export function canSendStateEventType(sm, type) {
  return meetsEventThreshold(sm, type, 'state_default', 50);
}

/**
 * Same as canSendStateEventType for non-state events: `events[type]`,
 * else `events_default` (0 when absent).
 */
export function canSendRoomEventType(sm, type) {
  return meetsEventThreshold(sm, type, 'events_default', 0);
}

function meetsEventThreshold(sm, type, defaultKey, fallback) {
  const pl = sm.powerLevels;
  if (!pl) return true;
  let threshold;
  if (pl.events && typeof pl.events[type] === 'number') threshold = pl.events[type];
  else if (typeof pl[defaultKey] === 'number') threshold = pl[defaultKey];
  else threshold = fallback;
  return getMyPowerLevel(sm) >= threshold;
}

export function canEditEntity(sm, entity) {
  const myId = sm.widgetManager?.userId;
  if (isGM(sm)) return true;
  if (!myId || !entity) return false;
  return entity.player_user_id === myId || entity.claimed_by_user_id === myId;
}

export function canDraw(sm) {
  return isGM(sm) || sm.settings?.players_can_draw !== false;
}

export function canRemoveMark(sm, mark) {
  return isGM(sm) || (!!mark.author_id && mark.author_id === sm.widgetManager?.userId);
}

/**
 * The token whose turn it is, or null when combat is not running or the
 * current entry names no token.
 * @param {{ active?: boolean, order?: any[], current_index?: number } | null | undefined} initiative
 */
export function currentTurnTokenId(initiative) {
  if (!initiative?.active) return null;
  return initiative.order?.[initiative.current_index]?.token_id ?? null;
}

export function canMoveToken(sm, tokenId) {
  const token = sm.tokens.get(tokenId);
  if (!token) return false;
  if (isGM(sm)) return true;
  const myId = sm.widgetManager?.userId;
  if (!myId || !token.owner_user_id || token.owner_user_id !== myId) return false;
  if (sm.initiative?.active) return currentTurnTokenId(sm.initiative) === tokenId;
  return true;
}

/**
 * A player may end the turn only when the current entry is theirs, and
 * may change only their own entry's roll and action pips. Ending a turn
 * also resets the incoming entry's pips. Everything else is the GM's.
 */
export function canWriteInitiative(sm, prev, next) {
  if (isGM(sm)) return true;
  const myId = sm.widgetManager?.userId;
  if (!myId || !prev?.active || !next?.active) return false;
  if (!sameTopLevel(prev, next)) return false;

  const prevOrder = prev.order ?? [];
  const nextOrder = next.order ?? [];
  if (prevOrder.length !== nextOrder.length) return false;
  const before = new Map(prevOrder.map((entry) => [entry.id, entry]));
  const owns = (entry) => !!entry && sm.tokens.get(entry.token_id)?.owner_user_id === myId;

  const prevCurrent = prevOrder[prev.current_index];
  const nextCurrent = nextOrder[next.current_index];
  const turnMoved = prev.round !== next.round || prevCurrent?.id !== nextCurrent?.id;
  if (turnMoved && !owns(prevCurrent)) return false;

  const pipKeys = actionPipKeys(sm);
  let ownRollChanged = false;
  for (const entry of nextOrder) {
    const old = before.get(entry.id);
    if (!old) return false;
    const mine = owns(old);
    for (const key of new Set([...Object.keys(old), ...Object.keys(entry)])) {
      if (sameValue(old[key], entry[key])) continue;
      if (key === 'initiative' && mine) { ownRollChanged = true; continue; }
      if ((key === 'hp_current' || key === 'hp_max') && mine) continue;
      if (pipKeys.has(key) && (mine || (turnMoved && entry === nextCurrent))) continue;
      return false;
    }
  }
  const reordered = prevOrder.some((entry, i) => entry.id !== nextOrder[i].id);
  return !reordered || ownRollChanged;
}

function sameTopLevel(prev, next) {
  for (const key of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    if (key === 'order' || key === 'current_index' || key === 'round' || key === 'expired_conditions') continue;
    if (!sameValue(prev[key], next[key])) return false;
  }
  return true;
}

function actionPipKeys(sm) {
  const slots = sm.settings?.systemConfig?.action_economy ?? DEFAULT_ACTION_ECONOMY;
  return new Set([...slots.flatMap(({ key }) => [key, usesLeftKey(key)]), 'movement_used']);
}

export function sameValue(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function hasTokenForSheet(sm, sheetId) {
  for (const token of sm.tokens.values()) {
    if (token.sheet_id === sheetId) return true;
  }
  return false;
}

export function getCurrentCharacterId(sm) {
  const token = sm.selectedToken ? sm.tokens.get(sm.selectedToken) : null;
  return token?.sheet_id || sm.selectedCharacterId;
}

export function getCurrentCharacter(sm) {
  const id = getCurrentCharacterId(sm);
  return id ? sm.characters.get(id) : null;
}

export function getCurrentSpells(sm) {
  const character = getCurrentCharacter(sm);
  return (character?.spell_ids || []).map((id) => sm.spells.get(id)).filter(Boolean);
}

export function getActiveMap(sm) {
  // `settings.active_map_id` can go stale if a map was tombstoned but
  // settings wasn't refreshed (delete-session keeps settings alive by
  // design). Fall back to the first map that IS in the collection so
  // the VTT renders against something instead of treating the room as
  // "no map here" and forcing the first-time-setup wizard.
  // A null id is no stale pointer: the GM has put the map away.
  if (!sm.activeMapId) return null;
  if (sm.maps.has(sm.activeMapId)) {
    return sm.maps.get(sm.activeMapId);
  }
  const first = sm.maps?.values?.().next?.();
  return first && !first.done ? first.value : null;
}

// Fog arrays are replaced on every change, never edited in place, so the
// array itself is a safe key. Pan checks ask on every touchmove.
const revealedSets = new WeakMap();

export function revealedSetOf(fog) {
  const cells = fog?.revealed;
  if (!cells) return new Set();
  let set = revealedSets.get(cells);
  if (!set) {
    set = new Set(cells);
    revealedSets.set(cells, set);
  }
  return set;
}

/**
 * Is the footprint (`size` cells square from col, row) under the fog of its
 * own map? A thing on no map has no fog. `revealedSet` is that map's revealed
 * cells when the caller already has them.
 */
export function isInPlayerFog(mapId, col, row, size = 1, revealedSet = null) {
  if (!mapId) return false;
  const fog = fogSignal.value.get(mapId) ?? { mode: FOG_MODES.HIDDEN, revealed: [] };
  if (fog.mode !== FOG_MODES.HIDDEN) return false;

  const set = revealedSet || revealedSetOf(fog);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (set.has(`${col + c},${row + r}`)) return false;
    }
  }
  return true;
}

/**
 * Is the token hidden from players: switched off, or in the fog of its own
 * map? No GM or owner exception, so a GM's client can ask what players see.
 */
export function isTokenHiddenFromPlayers(token, revealedSet = null) {
  // A token from before maps had ids stands on the open map.
  const mapId = token.map_id ?? activeMapIdSignal.value;
  return token.visible === false
    || isInPlayerFog(mapId, token.col, token.row, token.size || 1, revealedSet);
}

export function isTokenVisibleToPlayer(sm, token, revealedSet = null) {
  if (!token || isGM(sm) || token.owner_user_id === sm.widgetManager.userId) return true;
  return !isTokenHiddenFromPlayers(token, revealedSet);
}

/** Owned by someone who is not a GM, so a GM's own monsters do not count. */
export function isOwnedByPlayer(sm, token) {
  return !!token.owner_user_id && !isGmLevel(sm.powerLevels, token.owner_user_id);
}

/**
 * May chat name the token? Players see their own party in the order even
 * from fog, so a token owned by someone other than a GM is named unless it
 * is switched off. Checked on whichever client sends, GM included.
 */
export function isTokenAnnounceable(sm, token) {
  // A player's client never holds a hidden token, so a missing one stays unnamed. The GM holds them all.
  if (!token) return isGM(sm);
  if (token.visible === false) return false;
  return isOwnedByPlayer(sm, token) || !isTokenHiddenFromPlayers(token);
}

export function canReadPage(sm, page) {
  const me = sm.userId ?? sm.widgetManager?.userId;
  if (page.visibility === PAGE_VISIBILITY.PRIVATE) return page.author === me;
  if (page.visibility === PAGE_VISIBILITY.GM) return isGM(sm);
  return true;
}

export function getVisiblePages(sm) {
  return [...sm.pages.values()].filter((page) => page && canReadPage(sm, page));
}

export function canEditPage(sm, page) {
  if (!page) return false;
  const me = sm.userId ?? sm.widgetManager?.userId;
  if (page.author === me) return true;
  if (isGM(sm) && page.visibility !== PAGE_VISIBILITY.PRIVATE) return true;
  return false;
}

/** Is `userId` the player of the character? GM status does not count. */
export function userOwnsCharacter(sm, userId, characterId) {
  const ch = sm?.characters?.get?.(characterId);
  return !!ch && !!userId && (ch.player_user_id === userId || ch.claimed_by_user_id === userId);
}

/**
 * Is `userId` the owner, controller or claimant of the token? GM status does
 * not count, so a client can test what a remote sender may do.
 */
export function userOwnsToken(sm, userId, tokenId) {
  const token = sm?.tokens?.get?.(tokenId);
  if (!token || !userId) return false;
  if (token.owner_user_id === userId || token.controlled_by === userId) return true;
  return userOwnsCharacter(sm, userId, token.character_id || token.sheet_id);
}

/** May `userId` speak as the token? Depends on the sender, never on who is viewing. */
export function canSpeakAsToken(sm, userId, tokenId) {
  if (!sm || !userId || !tokenId) return false;
  const token = sm.tokens?.get?.(tokenId);
  if (!token) return false;
  if (isGmLevel(sm.powerLevels, userId)) return true;
  return userOwnsToken(sm, userId, tokenId);
}

