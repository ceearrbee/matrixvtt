/**
 * Incoming Matrix state events → StateManager collections.
 *
 * `handleStateEvent` dispatches one event; `loadInitialState` bulk-loads all
 * current state and `subscribeToStateEvents` wires the live subscriptions.
 */

import { EVENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { loadLatestSnapshot } from './yjsSnapshot.js';
import { isGM } from './reader.js';
import { readRoomCreators, withCreators } from './room-creators.js';

// VTT entity state lives in Yjs. The syncer's only remaining job for
// VTT data is loading the authoritative SNAPSHOT on join. The handlers
// below cover membership and POWER_LEVELS, which stay on Matrix LWW
// because the homeserver owns them.

export function handleStateEvent(sm, event) {
  const { type, content } = event;
  const isTombstone = !content || (typeof content === 'object' && Object.keys(content).length === 0);
  logger.log('MatrixIO', `← STATE ${type}`, { content });
  if (type === EVENT_TYPES.POWER_LEVELS) {
    const wasGM = isGM(sm);
    sm.powerLevels = isTombstone ? null : withCreators(content, sm.roomCreators ?? []);
    if (isGM(sm) === wasGM) return;
    sm.refilterHidden?.();
    // Everything with GM controls reads the settings, so a new object redraws it.
    if (sm.settings) sm.settings = { ...sm.settings };
  }
}

export function handleMemberEvent(sm, event) {
  const userId = event.state_key;
  const { membership, displayname = '', reason = '' } = event.content ?? {};
  logger.log('MatrixIO', `← MEMBER ${userId ?? ''} ${membership ?? ''}`, event.content);
  if (!userId) return;

  if (membership === 'knock') {
    sm.pendingKnocks = [
      ...(sm.pendingKnocks ?? []).filter((k) => k.userId !== userId),
      { userId, displayname, reason },
    ];
    return;
  }
  if ((sm.pendingKnocks ?? []).some((k) => k.userId === userId)) {
    sm.pendingKnocks = sm.pendingKnocks.filter((k) => k.userId !== userId);
  }

  if (membership === 'join') {
    const idx = sm.roomMembers.findIndex((m) => m.userId === userId);
    sm.roomMembers = idx >= 0
      ? sm.roomMembers.map((m, i) => (i === idx ? { ...m, displayname } : m))
      : [...sm.roomMembers, { userId, displayname, inCall: false }];
  } else if (membership === 'leave' || membership === 'ban') {
    sm.roomMembers = sm.roomMembers.filter((m) => m.userId !== userId);
  }
}

function handleCallMemberEvent(sm, event) {
  const userId = event.state_key;
  const calls = event.content?.['m.calls'] ?? [];
  const inCall = Array.isArray(calls) && calls.length > 0;
  logger.log('MatrixIO', `← CALL_MEMBER ${userId ?? ''} inCall=${inCall}`);
  if (!userId) return;

  const idx = sm.roomMembers.findIndex((m) => m.userId === userId);
  if (idx >= 0) {
    sm.roomMembers = sm.roomMembers.map((m, i) => (i === idx ? { ...m, inCall } : m));
  }
}

export function subscribeToStateEvents(sm) {
  const api = sm.widgetManager.getApi();
  if (!api) return;

  // VTT entity types ride on Yjs; we only subscribe to Matrix LWW for
  // homeserver-owned state (membership, call membership, power levels).
  sm.subscriptionManager.subscribe(
    `state:${EVENT_TYPES.POWER_LEVELS}`,
    api.observeStateEvents(EVENT_TYPES.POWER_LEVELS),
    (event) => handleStateEvent(sm, event),
  );
  sm.subscriptionManager.subscribe(
    `state:${EVENT_TYPES.ROOM_MEMBER}`,
    api.observeStateEvents(EVENT_TYPES.ROOM_MEMBER),
    (event) => handleMemberEvent(sm, event),
  );
  sm.subscriptionManager.subscribe(
    'state:org.matrix.msc3401.call.member',
    api.observeStateEvents('org.matrix.msc3401.call.member'),
    (event) => handleCallMemberEvent(sm, event),
  );
}

// Widget reads time out without a 429 shape, so every error retries here.
const INITIAL_LOAD_RETRY_DELAYS_MS = [500, 2000, 8000];

/**
 * @returns {Promise<boolean|undefined>} true when loaded, false when every
 *   attempt failed, undefined when skipped (no api, or a load in flight).
 */
export async function loadInitialState(sm) {
  const api = sm.widgetManager.getApi();
  if (!api) return undefined;
  // Init, sync-recovered and the refresh interval can overlap.
  if (sm.refreshing) return undefined;

  sm.refreshing = true;
  try {
    // The snapshot filter needs power levels, so a failed read retries
    // instead of loading the snapshot as a player.
    for (let attempt = 0; ; attempt++) {
      try {
        // Creators first: version 12 power_levels never lists them. A failed read
        // keeps the last answer; a first load retries, then reads the room as before v12.
        const creators = await readRoomCreators(api);
        if (creators) sm.roomCreators = creators;
        else if (!sm.roomCreators && attempt < INITIAL_LOAD_RETRY_DELAYS_MS.length) throw new Error('m.room.create unread');
        else sm.roomCreators ??= [];
        await loadPowerLevels(sm, api);
        break;
      } catch (err) {
        if (attempt >= INITIAL_LOAD_RETRY_DELAYS_MS.length) {
          logger.warn('MatrixIO', 'initial state load failed', err);
          return false;
        }
        await new Promise((resolve) => setTimeout(resolve, INITIAL_LOAD_RETRY_DELAYS_MS[attempt]));
      }
    }
    await loadLatestSnapshot(sm, api);
    return true;
  } finally {
    sm.refreshing = false;
  }
}

// The live subscription only delivers power_levels *changes*; isGM needs the
// current value at startup.
async function loadPowerLevels(sm, api) {
  const events = await api.receiveStateEvents(EVENT_TYPES.POWER_LEVELS);
  const event = Array.isArray(events) ? events[0] : null;
  if (event) handleStateEvent(sm, event);
}

// Re-exports so tests and callers can import queue helpers via syncer.js
// (preserves older import paths that referenced state-sync.js).
export {
  sendStateEvent,
  sendRoomEvent,
  drainRetryQueue,
  flushQueueToStorage,
  restoreQueueFromStorage,
  isRateLimited,
} from './queue.js';
