import { EVENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

// Room versions 1 to 11 predate MSC4289; 12 and any version this list does
// not name use creator power, the same split matrix-js-sdk makes.
const PRE_CREATOR_POWER_VERSIONS = new Set(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);

/**
 * User ids with infinite power in a room: the m.room.create sender plus
 * content.additional_creators. Empty for rooms before version 12, where the
 * creator is only whoever m.room.power_levels lists.
 * @param {{ sender?: string, content?: any } | null | undefined} createEvent
 * @returns {string[]}
 */
export function roomCreators(createEvent) {
  if (!createEvent) return [];
  const content = createEvent.content ?? {};
  if (PRE_CREATOR_POWER_VERSIONS.has(content.room_version ?? '1')) return [];
  const extra = Array.isArray(content.additional_creators) ? content.additional_creators : [];
  return [createEvent.sender, ...extra].filter((id) => typeof id === 'string' && id !== '');
}

/**
 * m.room.power_levels content with each creator listed above every level.
 * Creators are never in a v12 room's `users`, so readers that look only at
 * that map would call them players. The result is for reading, never for
 * sending back to the room.
 */
export function withCreators(powerLevels, creators) {
  if (creators.length === 0) return powerLevels;
  const users = { ...powerLevels?.users };
  for (const id of creators) users[id] = Infinity;
  return { ...powerLevels, users };
}

/**
 * Reads the create event through a widget or standalone state API. Null when
 * the read fails, so the caller can keep what it had or retry.
 */
export async function readRoomCreators(api, options = {}) {
  try {
    const events = await api.receiveStateEvents(EVENT_TYPES.ROOM_CREATE, options);
    return roomCreators(events?.[0]);
  } catch (err) {
    logger.warn('RoomCreators', 'could not read m.room.create', err);
    return null;
  }
}
