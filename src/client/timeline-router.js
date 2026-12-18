/**
 * Routes matrix-js-sdk timeline events for a
 * MatrixApiAdapter: Yjs transport events go to the transport, state
 * events to the adapter's state subjects, everything else out as a
 * `matrix:timeline-event` window event.
 */

import { VTT_EVENTS } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { YJS_EVENT_TYPES } from '../state/YjsManager.js';
import { isLinkedGmRoomMessage, linkedGmRooms } from './gm-room.js';

export function mapMatrixEvent(event) {
  if (typeof event.getType !== 'function') return event;
  return {
    type: event.getType(),
    state_key: event.getStateKey(),
    content: event.getContent(),
    sender: event.getSender(),
    event_id: event.getId(),
    origin_server_ts: event.getTs(),
    unsigned: event.getUnsigned?.(),
    room_id: event.getRoomId(),
    // The SDK keeps a status only on events this tab sent that the server has not echoed yet.
    local_echo: event.status != null,
  };
}

function isYjsTransportEvent(adapter, type) {
  if (!adapter._yjsTransport) return false;
  return type === YJS_EVENT_TYPES.UPDATE || type === YJS_EVENT_TYPES.SYNC_VECTOR;
}

function forwardTimelineEvent(adapter, event, isBackfill) {
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.TIMELINE_EVENT, {
    detail: {
      ...mapMatrixEvent(event),
      // Explicit backfill (toStartOfTimeline) is always historical;
      // pre-sync-prepared events are also historical so the live
      // local-echo dedup doesn't fire for them.
      _historical: isBackfill || !adapter._initialSyncDone,
    },
  }));
}

/** The SDK's `Room.timeline` listener body. */
export function routeTimelineEvent(adapter, event, room, toStartOfTimeline) {
  const isBackfill = toStartOfTimeline === true;
  if (room.roomId !== adapter._roomId) {
    if (isLinkedGmRoomMessage(adapter._matrixClient?.sdk, room, event, adapter._roomId)) {
      forwardTimelineEvent(adapter, event, isBackfill);
    }
    return;
  }

  if (isYjsTransportEvent(adapter, event.getType())) {
    if (event.isRedacted()) {
      logger.warn('MatrixApiAdapter', 'Ignoring redacted Yjs transport event');
      return;
    }
    adapter._yjsTransport.handleIncomingEvent(mapMatrixEvent(event));
    return;
  }

  if (event.isState()) {
    // State events are LWW - replaying backfill versions over the
    // current live values would be wrong, so skip them on backfill.
    if (toStartOfTimeline) return;
    adapter._forwardStateEvent(event);
  } else {
    forwardTimelineEvent(adapter, event, isBackfill);
  }
}

/**
 * Re-dispatch every non-state, non-Yjs event in the room's live
 * timeline (and linked GM rooms) as a backfilled `matrix:timeline-event`.
 *
 * The SDK processes initial-sync events during `clientManager.init()`,
 * before ChatIntegrator attaches its window listener, so those events
 * went nowhere. ChatIntegrator calls this once its listener is up; the
 * log panel's event-id dedup makes a repeat harmless.
 *
 * State events were already applied through the state subjects and Yjs
 * updates through the transport; re-sending either would clobber live
 * state or double-apply a CRDT update, so both are skipped.
 *
 * @returns {number} how many events were forwarded
 */
export function replayLiveTimeline(adapter) {
  const sdk = adapter._matrixClient?.sdk;
  const room = sdk?.getRoom?.(adapter._roomId);
  if (!room) return 0;
  const timeline = room.getLiveTimeline?.();
  if (!timeline) return 0;
  let forwarded = 0;
  for (const event of timeline.getEvents?.() ?? []) {
    if (event.isState && event.isState()) continue;
    if (isYjsTransportEvent(adapter, event.getType?.())) continue;
    forwardTimelineEvent(adapter, event, true);
    forwarded += 1;
  }
  for (const gmRoom of linkedGmRooms(sdk, adapter._roomId)) {
    for (const event of gmRoom.getLiveTimeline?.()?.getEvents?.() ?? []) {
      if (!isLinkedGmRoomMessage(sdk, gmRoom, event, adapter._roomId)) continue;
      forwardTimelineEvent(adapter, event, true);
      forwarded += 1;
    }
  }
  return forwarded;
}
