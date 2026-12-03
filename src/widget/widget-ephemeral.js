/**
 * Widget-side ping and measure delivery over MSC3819 to-device messages.
 * Sending needs the host to grant the `send.to_device` capability for the
 * type; receiving needs `receive.to_device`. Without a grant the caller
 * uses the timeline.
 */

import { VTT_EVENTS } from '../utils/constants.js';
import { retryOnRateLimit } from '../utils/matrixRetry.js';
import {
  EPHEMERAL_TYPES, EPHEMERAL_RETRY, acceptEphemeral, toDeviceContentMap,
} from '../utils/ephemeral-events.js';
import { toDeviceCapability } from './capabilities.js';
import { getRoomMembers } from './room-adapter.js';

const MEMBER_CACHE_MS = 10000;
// A sender missing from the cache may have just joined; re-read at most this often.
const MEMBER_REFRESH_MS = 1000;

export function canSendToDevice(wm, type) {
  const api = wm.widgetApi;
  if (wm.isWidgetStub || typeof api?.sendToDeviceMessage !== 'function') return false;
  return EPHEMERAL_TYPES.includes(type) && api.hasCapabilities([toDeviceCapability('send', type)]);
}

async function readMemberIds(wm) {
  const members = await getRoomMembers(wm);
  if (members.length === 0) throw new Error('No joined members to send to');
  return members.map((m) => m.userId);
}

/** The cache holds the read in progress too, so a burst shares one read. */
function joinedMemberIds(wm, { refresh = false } = {}) {
  const now = Date.now();
  const cache = wm._ephemeralMembers;
  const fresh = cache && cache.expiry > now;
  if (fresh && !(refresh && now - cache.readAt > MEMBER_REFRESH_MS)) return cache.ids;
  const ids = readMemberIds(wm);
  wm._ephemeralMembers = { ids, readAt: now, expiry: now + MEMBER_CACHE_MS };
  ids.catch(() => {
    if (wm._ephemeralMembers?.ids === ids) wm._ephemeralMembers = null;
  });
  return ids;
}

/** @param {(error: unknown) => void} [onSendError] */
export async function sendToDeviceMembers(wm, type, content, onSendError = () => {}) {
  const recipients = (await joinedMemberIds(wm)).filter((id) => id !== wm.userId);
  if (recipients.length === 0) return;
  const map = toDeviceContentMap(recipients, { ...content, room_id: wm.roomId });
  await retryOnRateLimit(async () => {
    try {
      await wm.widgetApi.sendToDeviceMessage(type, false, map);
    } catch (error) {
      onSendError(error);
      throw error;
    }
  }, EPHEMERAL_RETRY);
}

async function deliver(wm, event) {
  let ids;
  try {
    ids = await joinedMemberIds(wm);
    if (!ids.includes(event.sender)) ids = await joinedMemberIds(wm, { refresh: true });
  } catch {
    return;
  }
  const detail = acceptEphemeral(event, { roomId: wm.roomId, isJoinedMember: (id) => ids.includes(id) });
  if (detail) window.dispatchEvent(new CustomEvent(VTT_EVENTS.TIMELINE_EVENT, { detail }));
}

export function observeToDevice(wm) {
  stopObservingToDevice(wm);
  wm._ephemeralSubs = EPHEMERAL_TYPES
    .filter((type) => wm.widgetApi.hasCapabilities([toDeviceCapability('receive', type)]))
    .map((type) => wm.widgetApi.observeToDeviceMessages(type).subscribe((event) => deliver(wm, event)));
}

export function stopObservingToDevice(wm) {
  for (const sub of wm._ephemeralSubs ?? []) sub.unsubscribe();
  wm._ephemeralSubs = [];
}
