/**
 * Ping, measure and a player's ask are short-lived, so they ride to-device messages to the
 * joined members instead of the room timeline, which keeps them out of room
 * history. A bridge that cannot send to-device falls back to the timeline.
 */

import { EVENT_TYPES } from './constants.js';
import { isRateLimitError } from './matrixRetry.js';
import { logger } from './logger.js';
import { v } from './schemas/helpers.js';

export const EPHEMERAL_TYPES = Object.freeze([EVENT_TYPES.PING, EVENT_TYPES.MEASURE, EVENT_TYPES.ASK]);

// One retry: a measure line is replaced by the next one, so a long backoff only delivers stale data.
export const EPHEMERAL_RETRY = Object.freeze({ maxAttempts: 2 });

const EnvelopeSchema = v.object({
  type: v.picklist(EPHEMERAL_TYPES),
  sender: v.pipe(v.string(), v.minLength(1)),
  content: v.looseObject({ room_id: v.string() }),
});

export async function sendEphemeralEvent(state, type, content) {
  if (state.canSendEphemeral?.(type)) {
    try {
      await state.sendEphemeral(type, content);
      return;
    } catch (err) {
      if (isRateLimitError(err)) throw err;
      logger.warn('Ephemeral', `to-device ${type} failed, using the timeline`, err);
    }
  }
  return state.sendRoomEvent(type, content);
}

export function toDeviceContentMap(userIds, content) {
  return Object.fromEntries(userIds.map((id) => [id, { '*': content }]));
}

export function toSdkContentMap(userIds, content) {
  return new Map(userIds.map((id) => [id, new Map([['*', content]])]));
}

/**
 * The timeline-event detail for a to-device message, or null when
 * the event has the wrong shape, targets another room, or comes from
 * someone who is not a joined member.
 */
export function acceptEphemeral(event, { roomId, isJoinedMember }) {
  const parsed = v.safeParse(EnvelopeSchema, event);
  if (!parsed.success) return null;
  const { type, sender, content } = parsed.output;
  if (content.room_id !== roomId || !isJoinedMember(sender)) return null;
  return { type, sender, content, room_id: roomId, _historical: false };
}
