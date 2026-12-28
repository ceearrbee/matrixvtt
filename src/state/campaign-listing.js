/**
 * The room's com.vtt.settings state event is what the standalone discovery
 * screen reads to list a campaign. Room creation seeds it with
 * `pending_setup`, and discovery hides rooms that still carry the flag.
 */

import { EVENT_TYPES } from '../utils/constants.js';

// Discovery reads only these. The event is readable by anyone who can see the
// room, so every other setting stays in the Yjs doc.
const LISTED_KEYS = ['name', 'system', 'gm_user_ids'];

function listedSettings(sm) {
  const settings = sm.settings ?? {};
  return Object.fromEntries(LISTED_KEYS.filter((key) => settings[key] !== undefined).map((key) => [key, settings[key]]));
}

/** Republish the settings event without the pending flag, so discovery lists the campaign. */
export function publishListedSettings(sm) {
  return sm.sendStateEvent(EVENT_TYPES.SETTINGS, '', listedSettings(sm));
}

/**
 * Republish the listing when it no longer matches the campaign: the name or
 * system changed, or a room set up by an older version still says pending_setup.
 * @returns {Promise<boolean>} true when the event was republished.
 */
export async function refreshListing(sm) {
  if (!sm.isGM()) return false;
  if (!sm.settings?.gm_user_ids?.length) return false;
  const events = await sm.widgetManager?.getRoomState?.();
  const stored = Array.isArray(events)
    ? events.find((e) => e.type === EVENT_TYPES.SETTINGS && e.state_key === '')
    : null;
  if (!stored?.content) return false;
  const stale = Object.entries(listedSettings(sm))
    .some(([key, value]) => JSON.stringify(stored.content[key]) !== JSON.stringify(value));
  if (!stale && !stored.content.pending_setup) return false;
  await publishListedSettings(sm);
  return true;
}
