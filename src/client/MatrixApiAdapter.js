/**
 * MatrixApiAdapter
 * Bridges matrix-js-sdk events to RxJS Subjects for StateManager.
 * Timeline routing lives in timeline-router.js, history paging in
 * history-pager.js.
 */

import { Subject } from 'rxjs';
import { VTT_EVENTS, EVENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { YjsMatrixTransport } from './YjsMatrixTransport.js';
import { joinIfGmRoomInvite } from './gm-room.js';
import { mapMatrixEvent, replayLiveTimeline, routeTimelineEvent } from './timeline-router.js';
import { getChatMessages, getMessages } from './history-pager.js';
import { routeToDeviceEvent } from './client-ephemeral.js';

export class MatrixApiAdapter {
  constructor(matrixClient, roomId, yjsManager = null) {
    this._matrixClient = matrixClient; // The refactored MatrixClient wrapper
    this._roomId = roomId;

    this.widgetParameters = { roomId };
    this._subjects = new Map();

    this._initialSyncDone = false;
    this._syncErrored = false;
    this._consecutiveFailures = 0;
    this._stateCachePromise = null;
    this.hasMoreHistory = true;
    this.hasMoreChatHistory = true;
    this._chatToken = null;
    this._stopped = false;

    this._yjsTransport = yjsManager ? new YjsMatrixTransport(matrixClient, yjsManager, roomId) : null;

    this._setupEventListeners();
  }

  _attachYjs(yjsManager) {
    if (this._yjsTransport || !yjsManager) return;
    this._yjsTransport = new YjsMatrixTransport(this._matrixClient, yjsManager, this._roomId);
  }

  _setupEventListeners() {
    const sdk = this._matrixClient.sdk;
    if (!sdk) return;
    // Keep refs to the sdk + bound handlers so stopSync() can deregister
    // them - otherwise switching rooms / re-initing against a reused sdk
    // leaks listeners that keep firing (and double-process events).
    this._sdk = sdk;
    this._handlers = {};

    this._handlers.roomStateEvents = (event, _state) => {
      if (event.getRoomId() !== this._roomId) return;
      this._forwardStateEvent(event);
    };
    sdk.on('RoomState.events', this._handlers.roomStateEvents);

    this._handlers.roomTimeline = (event, room, toStartOfTimeline) => {
      routeTimelineEvent(this, event, room, toStartOfTimeline);
    };
    sdk.on('Room.timeline', this._handlers.roomTimeline);

    this._handlers.myMembership = (room, membership) => {
      joinIfGmRoomInvite(sdk, room, membership, this._roomId);
    };
    sdk.on('Room.myMembership', this._handlers.myMembership);

    this._handlers.toDevice = (event) => routeToDeviceEvent(this, event);
    sdk.on('toDeviceEvent', this._handlers.toDevice);

    this._handlers.sync = (state, _prev, data) => {
      // The IndexedDB copy of a room can predate its latest snapshot.
      if (data?.fromCache) return;
      // PREPARED fires once per client lifetime; after an ERROR the sdk
      // resumes with SYNCING/CATCHUP - both mean the loop is healthy.
      if (state === 'PREPARED' || state === 'SYNCING' || state === 'CATCHUP') {
        this._recordSyncSuccess();
      } else if (state === 'ERROR') {
        this._recordSyncFailure();
      }
    };
    sdk.on('sync', this._handlers.sync);
  }

  _forwardStateEvent(event) {
    const type = event.getType();
    const subject = this._subjects.get(type);
    if (subject) {
      subject.next(mapMatrixEvent(event));
    }

    if (type === EVENT_TYPES.TOMBSTONE) {
      this._checkTombstone(event);
    }
  }

  replayLiveTimeline() {
    return replayLiveTimeline(this);
  }

  async receiveStateEvents(type) {
    const sdk = this._matrixClient.sdk;
    const room = sdk.getRoom(this._roomId);

    if (room && this._initialSyncDone) {
      const events = room.currentState.getStateEvents(type);
      return Array.isArray(events) ? events.map(mapMatrixEvent) : (events ? [mapMatrixEvent(events)] : []);
    }

    // Fallback if room not in memory or sync not done. sdk.roomState is the
    // SDK's GET /rooms/{id}/state - the inbuilt method we should be calling
    // (the prior `sdk.getRoomState` was a typo that always threw).
    if (!this._stateCachePromise) {
      this._stateCachePromise = sdk.roomState(this._roomId).then(events => {
        setTimeout(() => { this._stateCachePromise = null; }, 1000); // TTL cache
        return events;
      }).catch(err => {
        this._stateCachePromise = null;
        throw err;
      });
    }

    const allEvents = await this._stateCachePromise;
    return allEvents.filter(e => e.type === type).map(e => (e.event_id ? e : mapMatrixEvent(e)));
  }

  observeStateEvents(type) {
    if (!this._subjects.has(type)) {
      this._subjects.set(type, new Subject());
    }
    return this._subjects.get(type);
  }

  _checkTombstone(eventOrEvents) {
    const events = Array.isArray(eventOrEvents) ? eventOrEvents : [eventOrEvents];
    let found = false;
    for (const event of events) {
      // Support both matrix-js-sdk Event and plain objects (for tests/legacy)
      const content = typeof event.getContent === 'function' ? event.getContent() : (event.content ?? event);
      if (event.type === EVENT_TYPES.TOMBSTONE || (typeof event.getType === 'function' && event.getType() === EVENT_TYPES.TOMBSTONE)) {
        logger.warn('MatrixApiAdapter', 'Room upgraded - notifying user');
        window.dispatchEvent(new CustomEvent(VTT_EVENTS.ROOM_UPGRADED, {
          detail: { replacementRoomId: content?.replacement_room ?? null }
        }));
        found = true;
      }
    }
    return found;
  }

  _recordSyncFailure() {
    this._consecutiveFailures = (this._consecutiveFailures || 0) + 1;
    if (!this._syncErrored) {
      this._syncErrored = true;
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.SYNC_ERROR));
    }
    if (this._consecutiveFailures % 10 === 0) {
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.SYNC_DEAD));
    }
  }

  _recordSyncSuccess() {
    if (!this._initialSyncDone || this._syncErrored) {
      this._initialSyncDone = true;
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.SYNC_RECOVERED));
    }
    this._consecutiveFailures = 0;
    this._syncErrored = false;
  }

  /**
   * Pull-based sync health for UIs that mount after the one-shot
   * SYNC_RECOVERED event already fired (the VTT shell initializes well
   * after the client's initial sync completes on the discovery screen).
   */
  isSyncHealthy() {
    return this._initialSyncDone && !this._syncErrored;
  }

  getMessages(limit = 100) {
    return getMessages(this, limit);
  }

  getChatMessages(limit = 100) {
    return getChatMessages(this, limit);
  }

  stopSync() {
    this._stopped = true;
    // Deregister the SDK listeners so a room switch / re-init doesn't leave
    // this adapter's handlers firing against a reused sdk (leak + double
    // processing). Uses the sdk ref captured at setup time.
    if (this._sdk && this._handlers) {
      this._sdk.off?.('RoomState.events', this._handlers.roomStateEvents);
      this._sdk.off?.('Room.timeline', this._handlers.roomTimeline);
      this._sdk.off?.('Room.myMembership', this._handlers.myMembership);
      this._sdk.off?.('toDeviceEvent', this._handlers.toDevice);
      this._sdk.off?.('sync', this._handlers.sync);
      this._handlers = null;
    }
    this._yjsTransport?.destroy?.();
    // The MatrixClient handles stopping the SDK sync loop.
    for (const subject of this._subjects.values()) {
      subject.complete();
    }
    this._subjects.clear();
  }
}
