/**
 * Private GM rooms: a player's rolls marked "GM only, private room" go to
 * a room shared only with the GMs, so other players' Matrix apps never
 * receive them. The room's m.room.create content names the campaign room
 * it belongs to; that link is how the player finds it again and how a
 * GM's client knows to join it and read its rolls into the log.
 */

import { VTTError, ErrorType } from '../utils/errorHandling.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

export const GM_ROOM_FOR = 'com.matrixvtt.gm_room_for';

function createEvent(room) {
  return room?.currentState?.getStateEvents?.(EVENT_TYPES.ROOM_CREATE, '') ?? null;
}

function linkedCampaign(room) {
  return createEvent(room)?.getContent?.()?.[GM_ROOM_FOR] ?? null;
}

function isCampaignMember(sdk, campaignRoomId, userId) {
  return sdk.getRoom?.(campaignRoomId)?.getMember?.(userId)?.membership === 'join';
}

// Anyone can put the link in a room they create, so it counts only when
// the room's creator is in the campaign.
function isTrustedGmRoom(sdk, room, campaignRoomId) {
  return linkedCampaign(room) === campaignRoomId
    && isCampaignMember(sdk, campaignRoomId, createEvent(room)?.getSender?.());
}

export function linkedGmRooms(sdk, campaignRoomId) {
  const rooms = sdk.getRooms?.() ?? [];
  return rooms.filter((room) => room.getMyMembership() === 'join'
    && isTrustedGmRoom(sdk, room, campaignRoomId));
}

export function findGmRoom(sdk, campaignRoomId, myUserId) {
  const mine = linkedGmRooms(sdk, campaignRoomId)
    .find((room) => createEvent(room)?.getSender?.() === myUserId);
  return mine ?? null;
}

async function inviteMissingGms(sdk, room, gmUserIds) {
  for (const userId of gmUserIds) {
    const membership = room.getMember?.(userId)?.membership;
    if (membership === 'join' || membership === 'invite') continue;
    await sdk.invite(room.roomId, userId);
  }
}

// The SDK store only learns of a new room at the next sync, so rooms
// created (or being created) here are remembered per campaign and user.
const createdRooms = new Map();

function rememberedRoomId(sdk, key) {
  const remembered = createdRooms.get(key);
  if (!remembered) return null;
  if (typeof remembered === 'string' && sdk.getRoom?.(remembered)?.getMyMembership?.() === 'leave') {
    createdRooms.delete(key);
    return null;
  }
  return remembered;
}

/**
 * Return the id of my private GM room for this campaign, creating it the
 * first time. GMs added since the room was made are invited on the way.
 */
export async function ensureGmRoom(client, { campaignRoomId, campaignName, myUserId, gmUserIds }) {
  if (gmUserIds.length === 0) {
    throw new VTTError(ErrorType.VALIDATION, 'There is no GM in this room to send the roll to.');
  }
  const existing = findGmRoom(client.sdk, campaignRoomId, myUserId);
  if (existing) {
    await inviteMissingGms(client.sdk, existing, gmUserIds);
    return existing.roomId;
  }
  const key = `${campaignRoomId}|${myUserId}`;
  const remembered = rememberedRoomId(client.sdk, key);
  if (remembered) return remembered;
  const creating = client.createRoom(`${campaignName || 'Campaign'}: rolls for the GM`, {
    creationContent: { [GM_ROOM_FOR]: campaignRoomId },
    invite: gmUserIds,
  }).then((roomId) => {
    createdRooms.set(key, roomId);
    return roomId;
  }, (err) => {
    createdRooms.delete(key);
    throw err;
  });
  createdRooms.set(key, creating);
  return creating;
}

export function isLinkedGmRoomMessage(sdk, room, event, campaignRoomId) {
  if (event.isState?.()) return false;
  if (event.getType() !== EVENT_TYPES.ROOM_MESSAGE) return false;
  return isTrustedGmRoom(sdk, room, campaignRoomId)
    && isCampaignMember(sdk, campaignRoomId, event.getSender?.());
}

export function joinIfGmRoomInvite(sdk, room, membership, campaignRoomId) {
  if (membership !== 'invite') return;
  if (!isTrustedGmRoom(sdk, room, campaignRoomId)) return;
  sdk.joinRoom(room.roomId).catch((err) => {
    logger.warn('gm-room', `Could not join the GM room ${room.roomId}: ${err?.message}`);
  });
}
