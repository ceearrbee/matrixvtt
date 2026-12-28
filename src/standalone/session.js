/**
 * Room/session lifecycle actions for the standalone client.
 *
 * Each function mutates the StandaloneApp instance (`app`) and the Matrix VTT
 * client. Persistence is delegated to sessionStore.
 */

import { h, render } from 'preact';
import { logger } from '../utils/logger.js';
import { upsertRecentSession, removeRecentSession, saveActiveRoom } from './sessionStore.js';
import { describeAuthError } from './auth-errors.js';
import { endOidcSession } from './oidc-login.js';
import { describeNetworkError } from '../utils/errorHandling.js';
import { isConnectionLostError } from '../utils/connection-error.js';
import { ConnectionLost } from '../ui/ConnectionLost.jsx';
import { MatrixClient } from '../client/MatrixClient.js';
import { confirmed, confirmTyped } from '../ui/confirm-dialogs.jsx';
import { promptKnock } from './KnockDialog.jsx';
import {
  clearKnockedRoom, loadKnockedRoom, saveKnockedRoom, settlePendingInvite,
} from './pending-invite.js';
import { DEFAULT_RULESET_SLUG } from '../state/rulesets.js';
import { DEFAULTS, EVENT_TYPES } from '../utils/constants.js';
import { retryOnRateLimit } from '../utils/matrixRetry.js';
import { roomAccessFor, ENCRYPTED_ROOM_MESSAGE } from '../utils/room-access.js';

export async function enterRoom(app, roomIdOrAlias, roomName, forceWizard = false, via = []) {
  app.appLog.add('info', `→ enterRoom ${roomIdOrAlias} forceWizard=${forceWizard}`);

  // Join the room if we're not already a member. The /join endpoint resolves
  // both room IDs and aliases, and accepts a pending invite if one exists.
  // On success it returns the canonical room_id; on failure it surfaces the
  // homeserver error (403 M_FORBIDDEN for private rooms without an invite,
  // 404 M_NOT_FOUND for bad IDs, 429 for rate limits) - we translate those
  // into human-readable copy before surfacing to the discovery screen.
  let roomId = roomIdOrAlias;
  try {
    const joined = await app.auth.client.getJoinedRooms();
    const isJoined = joined.includes(roomIdOrAlias);
    if (!isJoined) {
      app.appLog.add('info', `  joining ${roomIdOrAlias}`);
      roomId = await app.auth.client.joinRoom(roomIdOrAlias, via);
    }
  } catch (err) {
    const code = err?.errcode || err?.data?.errcode;
    // Distinguish transient network failures from permanent rejection.
    // Without the distinction, a reload on a flaky connection dumps the
    // user to the discovery screen because /joined_rooms or /join
    // momentarily failed - even though the next attempt seconds later
    // would work. Transient errors render the ConnectionLost surface and
    // keep `activeRoom` intact so a Reload Now retries the same room.
    const isTransient =
      !code &&
      (err?.name === 'TypeError' ||
       isConnectionLostError(err) ||
       /network|fetch|timeout/i.test(err?.message ?? ''));
    if (isTransient) {
      logger.warn('StandaloneApp', `enterRoom transient failure: ${err?.message ?? err}`);
      app.appLog.add('error', `✗ rejoin failed (transient): ${err.message}`);
      const host = app.doc.getElementById('app') || app.doc.body;
      render(h(ConnectionLost, { errorMessage: err.message, onBackToCampaigns: () => _forgetRoomAndReload(app) }), host);
      return;
    }

    // Permanent failure path: clear activeRoom so reload doesn't loop
    // on a dead room, then route to discovery.
    saveActiveRoom(null);
    const knock = code === 'M_FORBIDDEN' ? await _tryKnock(app, roomIdOrAlias, roomName, via) : null;
    if (knock === 'sent') {
      app.showScreen('knock-wait');
      return;
    }
    if (knock === 'failed') {
      app.showScreen('discovery');
      return;
    }
    app.appLog.add('error', `✗ join failed: ${err.message}`);
    app.showScreen('discovery');
    app.setError('discovery-error', describeAuthError(err, { context: 'join' }), err.message);
    return;
  }
  settlePendingInvite(roomIdOrAlias, roomId);
  if (loadKnockedRoom(app.auth.userId)?.roomId === roomId) clearKnockedRoom();

  const access = await roomAccessFor(app.auth.client, roomId);
  if (access.encrypted) {
    app.appLog.add('warn', `✗ ${roomId} is encrypted; not opening it`);
    saveActiveRoom(null);
    app.showScreen('discovery');
    app.setError('discovery-error', ENCRYPTED_ROOM_MESSAGE);
    return;
  }

  const session = {
    homeserver: app.auth.homeserver,
    userId: app.auth.userId,
    displayName: app.auth.displayName,
    roomId,
    roomName: roomName || roomId,
    lastUsed: Date.now(),
  };
  upsertRecentSession(session);
  await startVTT(app, session, forceWizard);
}

/**
 * Offer to knock when a straight join was forbidden. A knock only succeeds
 * if the room's join_rules is `knock` or `knock_restricted`; on other
 * private rooms the homeserver still rejects with M_FORBIDDEN and the
 * caller falls through to the generic error path.
 *
 * Returns 'sent' when a knock went out (the waiting view takes over),
 * 'failed' when the failure was already shown on the campaigns page, and
 * null when the player declined, so the caller shows the join error.
 *
 * @returns {Promise<'sent' | 'failed' | null>}
 */
async function _tryKnock(app, idOrAlias, roomName, via) {
  const { ok, reason } = await promptKnock();
  if (!ok) return null;
  try {
    const roomId = await app.auth.client.knockRoom(idOrAlias, reason);
    app.appLog.add('info', `✓ knock sent to ${idOrAlias}`);
    app.setError('discovery-error', '');
    app.knockedRoom = { roomId: roomId || idOrAlias, name: roomName, target: idOrAlias, via };
    saveKnockedRoom({ ...app.knockedRoom, userId: app.auth.userId });
    settlePendingInvite(idOrAlias);
    return 'sent';
  } catch (err) {
    const code = err?.errcode || err?.data?.errcode;
    if (code === 'M_FORBIDDEN') {
      app.setError('discovery-error', "This campaign doesn't take join requests. Ask the GM to invite you.");
    } else {
      app.setError('discovery-error', `Couldn't send the request: ${describeNetworkError(err)}`);
    }
    return 'failed';
  }
}

function _forgetRoomAndReload(app) {
  saveActiveRoom(null);
  app.win.location.reload();
}

export async function startVTT(app, session, forceWizard = false) {
  app.currentSession = session;
  saveActiveRoom({ roomId: session.roomId, roomName: session.roomName });
  app.showScreen('vtt');

  // Wait for the DOM to flush so #app container exists
  await new Promise(r => requestAnimationFrame(r));
  await new Promise(r => setTimeout(r, 50));

  try {
    if (!app.doc.getElementById('app')) {
       throw new Error('VTT container (#app) not found in DOM after screen switch.');
    }

    await app.matrixVTTClient.initVTT(
      app.auth.homeserver,
      app.auth.accessToken,
      app.auth.userId,
      session.roomId,
      forceWizard
    );
    app.appLog.add('info', `✓ VTT started room=${session.roomId}`);
  } catch (err) {
    logger.error('StandaloneApp', 'VTT init failed:', err);
    app.appLog.add('error', `✗ VTT init failed: ${err.message}`);

    if (isConnectionLostError(err)) {
      const host = app.doc.getElementById('app') || app.doc.body;
      render(h(ConnectionLost, { errorMessage: err.message, onBackToCampaigns: () => _forgetRoomAndReload(app) }), host);
      return;
    }

    app.showScreen('discovery');
    app.setError('discovery-error', 'Failed to open campaign: ' + describeNetworkError(err));
  }
}

export async function handleCreateRoom(app) {
  const input = app.doc.getElementById('create-room-input');
  const name = input.value.trim() || DEFAULTS.CAMPAIGN_NAME;
  const btn = app.doc.getElementById('create-room-btn');
  const checkedSystem = app.doc.querySelector('input[name="create-room-system"]:checked');
  const system = /** @type {HTMLInputElement | null} */ (checkedSystem)?.value || DEFAULT_RULESET_SLUG;
  const knockable = !!app.doc.getElementById('create-room-knock')?.checked;
  const starterScene = !!app.doc.getElementById('create-room-starter')?.checked;
  btn.disabled = true;
  btn.textContent = 'Creating…';
  app.setError('create-error', '');
  try {
    const initialState = knockable
      ? [{ type: EVENT_TYPES.JOIN_RULES, state_key: '', content: { join_rule: 'knock' } }]
      : [];
    const roomId = await app.auth.client.createRoom(name, { initialState });
    input.value = '';
    // Seed com.vtt.settings so a room closed before setup finishes still
    // shows under Other rooms. pending_setup keeps it out of Active
    // campaigns until setup completes and republishes the event.
    try {
      await retryOnRateLimit(() => app.auth.client.sdk.sendStateEvent(
        roomId,
        EVENT_TYPES.SETTINGS,
        { name, system, pending_setup: true },
        '',
      ));
    } catch (err) {
      app.appLog.add('warn', `settings seed write failed: ${err.message}`);
    }
    // The setup wizard reads this instead of asking for a name and a
    // system the GM has already given. The seeded state event above
    // exists for discovery only - it is never loaded back into state.
    if (app.matrixVTTClient) app.matrixVTTClient.pendingCampaign = { name, system, starterScene };
    await app.enterRoom(roomId, name, true);
  } catch (err) {
    app.setError('create-error', 'Could not create campaign: ' + describeNetworkError(err));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create campaign';
  }
}

export function handleFactoryReset(app) {
  confirmTyped(
    'This signs you out and clears your recent campaigns and settings in this browser. Your campaigns stay in their Matrix rooms.',
    'RESET',
    async () => {
      await endOidcSession(app.auth?.oidc);
      localStorage.clear();
      sessionStorage.clear();
      // Also drop the SDK's IndexedDB sync store - it survives
      // localStorage.clear() and would otherwise leave the cached
      // timeline behind after a "delete all".
      await MatrixClient.deleteStoreData(app.auth?.userId);
      app.win.location.reload();
    },
    { title: 'Clear this browser', confirmText: 'Clear' },
  );
}

export async function returnToRoomList(app) {
  saveActiveRoom(null);
  try { await app.matrixVTTClient?.state?.awaitQueueDrain?.(5000); } catch { /* ignore */ }
  app.matrixVTTClient?.destroy();
  app.currentSession = null;
  app.showScreen('discovery');
}

export async function leaveRoom(app, { skipConfirm = false } = {}) {
  const session = app.currentSession;
  if (!session) {
    saveActiveRoom(null);
    app.matrixVTTClient?.destroy();
    app.showScreen('discovery');
    return;
  }
  const name = session.roomName || session.roomId;
  if (!skipConfirm) {
    const proceed = await confirmed(
      `Leave "${name}"? It disappears from your list, and you may need a new invite from the GM to come back.`,
      { title: 'Leave campaign', confirmText: 'Leave', confirmClass: 'dbt--danger' },
    );
    if (!proceed) return;
  }
  saveActiveRoom(null);
  app.matrixVTTClient?.destroy();
  try {
    await app.auth.client.leaveRoom(session.roomId);
  } catch (err) {
    app.appLog.add('error', `✗ leave room failed: ${err.message}`);
    app.setError('discovery-error', `Could not leave "${name}": ${describeNetworkError(err)}. It has been removed from your list on this device.`);
  }
  removeRecentSession(session.userId, session.roomId);
  app.currentSession = null;
  app.showScreen('discovery');
}
