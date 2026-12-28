/**
 * Backwards pagination of a MatrixApiAdapter's room.
 * Both pagers keep their "more history" flags on the adapter, which is
 * where the log panel reads them.
 */

import { EventTimeline, Filter } from 'matrix-js-sdk';
import { EVENT_TYPES } from '../utils/constants.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';
import { mapMatrixEvent } from './timeline-router.js';

function emptyPage() {
  return { chunk: [], end: null };
}

/**
 * Paginate the room's live timeline backwards via the SDK and return the
 * newly prepended (older) events plus the next pagination token. When
 * scrollback adds nothing the room has no more history, and
 * `adapter.hasMoreHistory` flips to false so the UI can hide its button.
 *
 * @returns {Promise<{chunk: object[], end: string|null}>}
 */
export async function getMessages(adapter, limit) {
  if (adapter._stopped) return emptyPage();
  const sdk = adapter._matrixClient.sdk;
  const room = sdk.getRoom(adapter._roomId);
  if (!room) return emptyPage();

  const timeline = room.getLiveTimeline();
  const beforeCount = timeline.getEvents().length;

  try {
    await sdk.scrollback(room, limit);
  } catch (err) {
    if (adapter._stopped) return emptyPage();
    throw new VTTError(ErrorType.NETWORK, 'Could not load older messages', err);
  }

  // A stop that landed during scrollback means the room is being torn
  // down: leave hasMoreHistory alone and don't read its timeline.
  if (adapter._stopped) return emptyPage();

  const after = timeline.getEvents();
  const newCount = after.length - beforeCount;
  if (newCount <= 0) {
    adapter.hasMoreHistory = false;
    return emptyPage();
  }

  // scrollback() prepends older events at indices [0, newCount).
  return {
    chunk: after.slice(0, newCount).map(mapMatrixEvent),
    end: timeline.getPaginationToken(EventTimeline.BACKWARDS),
  };
}

/**
 * Server-side-filtered chat history: m.room.message and action events.
 *
 * The room timeline is flooded with Yjs update events, so unfiltered
 * scrollback pages yield almost no chat. Asking the homeserver to filter
 * returns a full page of real chat per request. The server answers newest
 * first; the page goes out oldest first, like getMessages. The pagination token
 * lives on `adapter._chatToken`; `adapter.hasMoreChatHistory` flips
 * false at the room start.
 *
 * @returns {Promise<{chunk: object[], end: string|null}>}
 */
export async function getChatMessages(adapter, limit) {
  const sdk = adapter._matrixClient?.sdk ?? adapter._matrixClient;
  if (adapter._stopped || !sdk?.createMessagesRequest) {
    adapter.hasMoreChatHistory = false;
    return emptyPage();
  }

  const filter = new Filter(sdk.credentials?.userId ?? null);
  filter.setDefinition({ room: { timeline: { types: [EVENT_TYPES.ROOM_MESSAGE, EVENT_TYPES.ACTION_EVENT] } } });

  let res;
  try {
    res = await sdk.createMessagesRequest(adapter._roomId, adapter._chatToken, limit, 'b', filter);
  } catch (err) {
    if (adapter._stopped) return emptyPage();
    throw new VTTError(ErrorType.NETWORK, 'Could not load older messages', err);
  }
  if (adapter._stopped) return emptyPage();

  const chunk = (res?.chunk ?? []).map((e) => ({
    event_id: e.event_id,
    type: e.type,
    content: e.content,
    sender: e.sender,
    origin_server_ts: e.origin_server_ts,
  })).reverse();
  adapter._chatToken = res?.end ?? null;
  if (!res?.end || chunk.length === 0) adapter.hasMoreChatHistory = false;
  return { chunk, end: adapter._chatToken };
}
