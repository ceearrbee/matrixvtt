/**
 * A player who opens an `app.html?join=...` invite link has to get
 * through sign-in or account creation before the join can run, so the
 * target is parked in localStorage and consumed once the shell has an
 * authenticated client.
 *
 * localStorage rather than sessionStorage: creating a Matrix account on
 * matrix.org means a detour to element.io in another tab, and a
 * session-scoped park died there. The short expiry bounds the cost of
 * the wider scope - an invite nobody used stops applying the next day.
 * A join request that was sent is kept the same way, so a reload finds
 * the waiting view again.
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { parseRoomTarget } from './room-target.js';
import { confirmAndEnterRoom } from './discovery/room-preview.js';

const KEY = STORAGE_KEYS.PENDING_INVITE;
const KNOCK_KEY = STORAGE_KEYS.KNOCKED_ROOM;

export const PENDING_INVITE_TTL_MS = 24 * 60 * 60 * 1000;

function write(key, record, storage) {
  try {
    storage.setItem(key, JSON.stringify({ ...record, ts: Date.now() }));
  } catch {
    // Private browsing can refuse storage; the player can still paste
    // the link into the join field.
  }
}

function read(key, storage) {
  try {
    const stored = JSON.parse(storage.getItem(key) || 'null');
    if (typeof stored?.ts !== 'number' || Date.now() - stored.ts <= PENDING_INVITE_TTL_MS) return stored;
    storage.removeItem(key);
  } catch {
    // Blocked storage or a damaged record: nothing is kept.
  }
  return null;
}

function remove(key, storage) {
  try {
    storage.removeItem(key);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

function normalize({ target, via, guests = false, tried = false }) {
  const parsed = parseRoomTarget(target);
  if (parsed.ok === false) return null;
  const hints = Array.isArray(via) ? via.filter((s) => typeof s === 'string' && s) : [];
  return {
    target: parsed.target,
    via: parsed.via.length ? parsed.via : hints,
    ...(guests && { guests: true }),
    ...(tried && { tried: true }),
  };
}

/**
 * `guests` says the room lets guests in.
 * @returns {{invite: {target: string, via: string[], guests?: boolean} | null, error: string}}
 */
export function readInviteFromUrl(location) {
  const params = new URLSearchParams(location?.search || '');
  const join = params.get('join');
  if (!join) return { invite: null, error: '' };
  const invite = normalize({ target: join, via: params.getAll('via'), guests: params.get('guests') === '1' });
  if (invite) return { invite, error: '' };
  return {
    invite: null,
    error: 'That invite link is incomplete or damaged. Ask whoever sent it for a fresh link.',
  };
}

export function savePendingInvite(invite, storage = window.localStorage) {
  write(KEY, invite, storage);
}

/** `tried` marks an invite that was offered once: a reload does not offer it again by itself. */
export function loadPendingInvite(storage = window.localStorage) {
  const stored = read(KEY, storage);
  return stored && normalize(stored);
}

export function clearPendingInvite(storage = window.localStorage) {
  remove(KEY, storage);
}

/** The player is in, or has asked to be, so the link that led to one of these targets is used up. */
export function settlePendingInvite(...targets) {
  const invite = loadPendingInvite();
  if (invite && targets.includes(invite.target)) clearPendingInvite();
}

/** Offer the parked invite to a signed-in client. It stays until a join or a sent request settles it. */
export async function consumePendingInvite(app) {
  const invite = loadPendingInvite();
  if (!invite) return false;
  savePendingInvite({ ...invite, tried: true });
  await confirmAndEnterRoom(app, invite.target, invite.target, false, invite.via);
  return true;
}

/** @param {{ roomId: string, name: string, target: string, via: string[], userId: string }} knock */
export function saveKnockedRoom(knock) {
  write(KNOCK_KEY, knock, window.localStorage);
}

export function loadKnockedRoom(userId) {
  const knock = read(KNOCK_KEY, window.localStorage);
  return knock?.userId === userId ? knock : null;
}

export function clearKnockedRoom() {
  remove(KNOCK_KEY, window.localStorage);
}
