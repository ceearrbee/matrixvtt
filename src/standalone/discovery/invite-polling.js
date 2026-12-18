/**
 * Long-poll /sync for invite state so the Pending
 * Invites section updates without the user reloading the discovery
 * screen. Seeded with the current sync token so we only see new
 * invites from the poll's start, not every existing one.
 */

import { EVENT_TYPES } from '../../utils/constants.js';

const INVITE_SYNC_FILTER = JSON.stringify({
  room: {
    invite_state: { types: [EVENT_TYPES.ROOM_NAME, EVENT_TYPES.ROOM_MEMBER, EVENT_TYPES.JOIN_RULES] },
    timeline: { limit: 0 },
    state: { types: [] },
  },
  presence: { types: [] },
  account_data: { types: [] },
});

const RETRY_BACKOFF_MS = 10000;

/**
 * Start the invite long-poll. `onInvites` gets the new invites from the
 * reply itself: Synapse caches identical /sync replies for minutes, so a
 * fresh invite-list fetch can come back without them.
 * `app.inviteAbort` holds the AbortController; `stopInvitePolling`
 * aborts and detaches.
 */
export function startInvitePolling(app, client, onInvites) {
  // Overwriting app.inviteAbort alone would leave the earlier poll
  // running with nothing able to stop it.
  stopInvitePolling(app);
  const controller = new AbortController();
  app.inviteAbort = controller;

  (async () => {
    let since;
    try {
      const first = await client.sync(null, 0, INVITE_SYNC_FILTER, controller.signal);
      since = first?.next_batch || null;
    } catch {
      return; // aborted or failed; bail silently.
    }

    while (!controller.signal.aborted) {
      try {
        const data = await client.sync(since, 30000, INVITE_SYNC_FILTER, controller.signal);
        since = data?.next_batch || since;
        const invites = client.invitesIn(data);
        if (invites.length > 0 && !controller.signal.aborted) {
          onInvites(invites);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        app.appLog.add('warn', `invite poll error: ${err.message}`);
        await new Promise((resolve) => setTimeout(resolve, RETRY_BACKOFF_MS));
      }
    }
  })();
}

export function stopInvitePolling(app) {
  app.inviteAbort?.abort();
  app.inviteAbort = null;
}
