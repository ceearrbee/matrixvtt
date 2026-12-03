/**
 * StateManager lifecycle + refresh timers.
 *
 * `init` runs the one-shot startup (restore queue, load initial
 * state, subscribe) and starts two periodic refreshes. `destroy`
 * tears every interval/timer back down so there are no leaks on
 * session switch.
 */

import * as syncer from './syncer.js';
import { migrateUnscopedEntities } from './migration-unscoped.js';
import { logger } from '../utils/logger.js';
import { roomAccessSignal } from './signals.js';

// Periodic full-state refresh as belt-and-suspenders for missed
// widget subscription events. Live subscriptions handle the
// steady-state case; this is the "missed an event" fallback.
const REFRESH_MS = 5 * 60 * 1000;
const MEMBERS_REFRESH_MS = 2 * 60 * 1000;
const FAILED_LOAD_RETRY_MS = 30 * 1000;

export async function init(sm) {
  syncer.restoreQueueFromStorage(sm);
  const loaded = await sm.loadInitialState();
  try { migrateUnscopedEntities(sm); } catch (err) { logger.warn('Migration', err.message); }
  sm.subscribeToStateEvents();
  if (loaded === false) scheduleFailedLoadRetry(sm);
  else sm.loaded = true;

  sm.widgetManager?.getYjsTransport?.()?.restorePersistedPending?.();

  refreshPendingKnocks(sm);
  refreshRoomAccess(sm);
  refreshMembers(sm);

  sm._onPageHide = () => {
    try { syncer.flushQueueToStorage(sm); } catch { /* storage unavailable */ }
  };
  window.addEventListener('pagehide', sm._onPageHide);

  if (!sm.widgetManager.isWidgetStub) {
    sm._refreshInterval = setInterval(() => refreshState(sm), REFRESH_MS);
    sm._membersRefreshInterval = setInterval(() => refreshMembers(sm), MEMBERS_REFRESH_MS);
  }
}

async function refreshState(sm) {
  if (sm.refreshing || sm._cleaningUp) return;
  if (await sm.loadInitialState()) sm.loaded = true;
}

function scheduleFailedLoadRetry(sm) {
  sm._failedLoadTimer = setTimeout(async () => {
    sm._failedLoadTimer = null;
    if (sm._cleaningUp) return;
    if (await sm.loadInitialState()) sm.loaded = true;
    else if (!sm.loaded) scheduleFailedLoadRetry(sm);
  }, FAILED_LOAD_RETRY_MS);
}

export async function refreshPendingKnocks(sm) {
  if (typeof sm.widgetManager?.getPendingKnocks !== 'function') return;
  try {
    if (!(await sm.widgetManager.canEditRoomState?.())) return;
    sm.pendingKnocks = await sm.widgetManager.getPendingKnocks();
  } catch {
    // Knocks that arrive later still surface via live member events.
  }
}

export async function refreshRoomAccess(sm) {
  if (typeof sm.widgetManager?.getRoomAccess !== 'function') return;
  try {
    roomAccessSignal.value = await sm.widgetManager.getRoomAccess();
  } catch {
    // Unknown access leaves the default: no public mark is shown.
  }
}

export function destroy(sm) {
  if (sm._refreshInterval) clearInterval(sm._refreshInterval);
  if (sm._membersRefreshInterval) clearInterval(sm._membersRefreshInterval);
  if (sm._failedLoadTimer) { clearTimeout(sm._failedLoadTimer); sm._failedLoadTimer = null; }
  if (sm._drainTimer) { clearTimeout(sm._drainTimer); sm._drainTimer = null; }
  if (sm._onPageHide) {
    window.removeEventListener('pagehide', sm._onPageHide);
    sm._onPageHide = null;
  }
  for (const timer of sm._debounceTimers.values()) clearTimeout(timer);
  sm.subscriptionManager.destroy();
}

async function refreshMembers(sm) {
  if (sm.widgetManager.isWidgetStub) return;
  if (typeof sm.widgetManager.getRoomMembers !== 'function') return;
  try {
    sm.roomMembers = await sm.widgetManager.getRoomMembers();
  } catch {
    // callee already surfaces errors; swallow so the interval survives.
  }
}
