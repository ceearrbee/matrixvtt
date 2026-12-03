/**
 * The room's com.vtt.settings state event is what the standalone discovery
 * screen reads to list a campaign. Room creation seeds it with
 * `pending_setup`, and discovery hides rooms that still carry the flag.
 */

import { EVENT_TYPES } from '../utils/constants.js';

// Discovery reads only these. The event is readable by anyone who can see the
// room, so every other setting stays in the Yjs doc.
const LISTED_KEYS = ['name', 'system', 'gm_user_ids'];

/** Republish the settings event without the pending flag, so discovery lists the campaign. */
export function publishListedSettings(sm) {
  const settings = sm.settings ?? {};
  const listed = {};
  for (const key of LISTED_KEYS) {
    if (settings[key] !== undefined) listed[key] = settings[key];
  }
  return sm.sendStateEvent(EVENT_TYPES.SETTINGS, '', listed);
}

/**
 * Repair for campaigns set up before setup cleared the flag: the room has
 * real settings in Yjs but the stored event still says pending_setup.
 * @returns {Promise<boolean>} true when the event was republished.
 */
export async function clearStalePendingSetup(sm) {
  if (!sm.isGM()) return false;
  if (!sm.settings?.gm_user_ids?.length) return false;
  const events = await sm.widgetManager?.getRoomState?.();
  const stored = Array.isArray(events)
    ? events.find((e) => e.type === EVENT_TYPES.SETTINGS && e.state_key === '')
    : null;
  if (!stored?.content?.pending_setup) return false;
  await publishListedSettings(sm);
  return true;
}
