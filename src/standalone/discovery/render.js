/**
 * Imperative mount points for the discovery screen's
 * three card sections (recent, invites, active). Card markup itself
 * is Preact (`DiscoveryCards.jsx`); this file owns the
 * element-swap + empty-state toggles that drive it.
 */

import { removeRecentSession } from '../sessionStore.js';
import {
  renderInviteList, renderRecentList, renderActiveList,
} from '../DiscoveryCards.jsx';
import { resumeRoom } from './room-preview.js';
import { reportOpenError } from './open-error.js';
import { enterRoom } from '../session.js';
import { confirmed } from '../../ui/confirm-dialogs.jsx';
import { describeNetworkError } from '../../utils/errorHandling.js';
import { hasRoomsSignal } from './has-rooms.js';

/** `fresh` are invites the watch saw, which a cached invite-list reply can still lack. */
export async function renderPendingInvites(app, client, fresh = []) {
  const list = app.doc.getElementById('invites-list');
  const heading = app.doc.getElementById('invites-heading');
  if (!list || !heading) return;

  const listed = await client.getInvitedRooms();
  const invites = [...listed, ...fresh.filter((inv) => !listed.some((l) => l.roomId === inv.roomId))];
  if (invites.length === 0) {
    heading.style.display = 'none';
    list.replaceChildren();
    return;
  }
  heading.style.display = '';
  renderInviteList(list, invites, {
    accept: async (inv) => {
      try { await enterRoom(app, inv.roomId, inv.name); }
      catch (err) { app.setError('discovery-error', `Failed to accept invite: ${describeNetworkError(err)}`); }
    },
    decline: async (inv) => {
      if (!(await confirmed(`Decline invite to "${inv.name}"?`, { title: 'Decline invite', confirmText: 'Decline', confirmClass: 'dbt--danger' }))) return;
      try {
        await client.leaveRoom(inv.roomId);
        await app.loadDiscovery();
      } catch (err) {
        app.setError('discovery-error', `Failed to decline invite: ${describeNetworkError(err)}`);
      }
    },
  });
}

export function renderRecentSessions(app, recentSessions, scanResults = []) {
  hasRoomsSignal.value = recentSessions.length > 0;
  const recentList = app.doc.getElementById('recent-list');
  const emptyEl = app.doc.getElementById('recent-empty');
  if (!recentList || !emptyEl) return;

  // A brand-new account should see ONE empty voice (Active Sessions),
  // not a Recent Sessions heading with a Clear All for nothing.
  const heading = app.doc.getElementById('recent-heading');
  if (heading) heading.style.display = recentSessions.length === 0 ? 'none' : 'flex';
  emptyEl.style.display = 'none';

  // Stored roomName can be a room id (manual paste, or a join before any
  // m.room.name / com.vtt.settings.name was set). Prefer the freshest
  // server-side name when the scan saw the room.
  const byId = new Map(scanResults.map((r) => [r.id, r]));
  const enriched = recentSessions.map((s) => {
    const scan = byId.get(s.roomId);
    const niceName = scan?.vttState?.name || scan?.name || s.roomName || s.roomId;
    return { ...s, roomName: niceName, access: scan?.access };
  });

  renderRecentList(recentList, enriched, {
    resume: (s) => {
      app.appLog.add('info', `🟢 Resume tapped roomId=${s.roomId} ua=${(navigator.userAgent || '').slice(0, 60)}`);
      return resumeRoom(app, s.roomId, s.roomName);
    },
    error: (err) => reportOpenError(app, err),
    remove: async (s) => {
      removeRecentSession(s.userId, s.roomId);
      await app.loadDiscovery();
    },
  });
}

export function renderActiveSessions(app, totalRooms, results) {
  const hasVtt = (r) => r.vttState !== null && Object.keys(r.vttState).length > 0 && !r.vttState.pending_setup;
  const activeSessions = results.filter(hasVtt);
  // renderRecentSessions has already set the recents baseline; a scan only adds to it.
  if (activeSessions.length > 0) hasRoomsSignal.value = true;
  const otherRooms = results.filter((r) => !hasVtt(r));
  const activeList = app.doc.getElementById('active-list');
  const emptyEl = app.doc.getElementById('active-empty');
  if (!activeList || !emptyEl) return;

  // Always reflect the "other rooms" expansion state, regardless of
  // whether Active Sessions is empty - the user with zero VTT rooms
  // benefits from this list most.
  renderOtherJoinedRooms(app, otherRooms);

  if (totalRooms === 0) {
    emptyEl.textContent =
      'You have not joined any rooms yet. Start a new campaign below to run as the GM, or join with an invite link.';
    emptyEl.style.display = 'block';
    activeList.replaceChildren();
    return;
  }
  if (activeSessions.length === 0) {
    emptyEl.textContent =
      'None of your rooms holds a campaign yet. Use Show other rooms to start one in a room you already have, or start a new campaign below.';
    emptyEl.style.display = 'block';
    activeList.replaceChildren();
    return;
  }
  emptyEl.style.display = 'none';

  const displayName = (r) => r.vttState?.name || r.name || r.id;
  renderActiveList(activeList, activeSessions, {
    join: (r) => resumeRoom(app, r.id, displayName(r)),
    error: (err) => reportOpenError(app, err),
    leave: async (r) => {
      if (!(await confirmed(`Leave campaign "${displayName(r)}"?`, { title: 'Leave campaign', confirmText: 'Leave', confirmClass: 'dbt--danger' }))) return;
      try {
        await app.auth.client.leaveRoom(r.id);
        removeRecentSession(app.auth.userId, r.id);
        await app.loadDiscovery();
      } catch (err) {
        app.setError('discovery-error', 'Failed to leave campaign: ' + describeNetworkError(err));
      }
    },
  });
}

function renderOtherJoinedRooms(app, otherRooms) {
  const toggle = app.doc.getElementById('other-rooms-toggle');
  const list = app.doc.getElementById('other-list');
  if (!toggle || !list) return;

  const fresh = toggle.cloneNode(true);
  toggle.parentNode.replaceChild(fresh, toggle);

  if (otherRooms.length === 0) {
    fresh.style.display = 'none';
    list.style.display = 'none';
    list.replaceChildren();
    return;
  }

  fresh.style.display = '';
  fresh.textContent = `Show other rooms (${otherRooms.length})`;
  fresh.setAttribute('aria-expanded', 'false');
  list.style.display = 'none';
  list.replaceChildren();

  const displayName = (r) => r.name || r.id;
  fresh.addEventListener('click', () => {
    const expanded = list.style.display !== 'none';
    if (expanded) {
      list.style.display = 'none';
      list.replaceChildren();
      fresh.textContent = `Show other rooms (${otherRooms.length})`;
      fresh.setAttribute('aria-expanded', 'false');
      return;
    }
    list.style.display = 'block';
    renderActiveList(list, otherRooms, {
      join: (r) => resumeRoom(app, r.id, displayName(r)),
      error: (err) => reportOpenError(app, err),
      leave: async (r) => {
        if (!(await confirmed(`Leave Matrix room "${displayName(r)}"?`, { title: 'Leave Matrix room', confirmText: 'Leave', confirmClass: 'dbt--danger' }))) return;
        try {
          await app.auth.client.leaveRoom(r.id);
          removeRecentSession(app.auth.userId, r.id);
          await app.loadDiscovery();
        } catch (err) {
          app.setError('discovery-error', 'Failed to leave room: ' + describeNetworkError(err));
        }
      },
    });
    fresh.textContent = `Hide other rooms (${otherRooms.length})`;
    fresh.setAttribute('aria-expanded', 'true');
  });
}
