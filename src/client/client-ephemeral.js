/**
 * Standalone-side ping and measure delivery over to-device messages: one
 * sendToDevice call addresses every other joined member, and an incoming
 * to-device event re-enters the app as the timeline event it replaces.
 */

import { VTT_EVENTS } from '../utils/constants.js';
import { retryOnRateLimit } from '../utils/matrixRetry.js';
import {
  EPHEMERAL_TYPES, EPHEMERAL_RETRY, acceptEphemeral, toSdkContentMap,
} from '../utils/ephemeral-events.js';

export function canSendToDevice(cm, type) {
  const sdk = cm._client?.sdk;
  if (type !== undefined && !EPHEMERAL_TYPES.includes(type)) return false;
  return typeof sdk?.sendToDevice === 'function' && !!sdk.getRoom?.(cm.roomId);
}

export async function sendToDeviceMembers(cm, type, content) {
  const sdk = cm._client.sdk;
  const recipients = sdk.getRoom(cm.roomId).getJoinedMembers()
    .map((m) => m.userId)
    .filter((id) => id !== cm.userId);
  if (recipients.length === 0) return;
  const map = toSdkContentMap(recipients, { ...content, room_id: cm.roomId });
  await retryOnRateLimit(() => sdk.sendToDevice(type, map), EPHEMERAL_RETRY);
}

/** The SDK's `toDeviceEvent` listener body for a MatrixApiAdapter. */
export function routeToDeviceEvent(adapter, event) {
  const room = adapter._sdk?.getRoom?.(adapter._roomId);
  const detail = acceptEphemeral(
    { type: event.getType(), sender: event.getSender(), content: event.getContent() },
    { roomId: adapter._roomId, isJoinedMember: (id) => room?.getMember?.(id)?.membership === 'join' },
  );
  if (detail) window.dispatchEvent(new CustomEvent(VTT_EVENTS.TIMELINE_EVENT, { detail }));
}
