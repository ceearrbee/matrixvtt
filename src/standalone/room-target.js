/**
 * Normalizes join-field input into a joinable Matrix target: a raw room
 * ID, a room alias, a MatrixVTT player link (?join=), or a matrix.to invite
 * link (optionally URL-encoded, optionally carrying ?via= routing hints).
 */

import { isRoomId } from '../utils/matrix-ids.js';

const ALIAS_PATTERN = /^#[^:\s]+:\S+$/;
// eslint-disable-next-line security/detect-unsafe-regex -- anchored, optional literal prefixes plus one greedy capture; no nested quantifiers
const MATRIX_TO_PATTERN = /^(?:https?:\/\/)?(?:www\.)?matrix\.to\/#\/(.+)$/i;

const FAILURE = Object.freeze({
  ok: false,
  error: 'Paste the invite link you were sent, or a room address like #game:matrix.org.'
});

function isJoinableTarget(value) {
  return isRoomId(value) || ALIAS_PATTERN.test(value);
}

/** @returns {RoomTargetSuccess | null} */
function parsePlayerLink(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const target = url.searchParams.get('join');
  if (!target || !isJoinableTarget(target)) return null;
  return { ok: /** @type {const} */ (true), target, via: url.searchParams.getAll('via').filter(Boolean) };
}

/**
 * @typedef {{ ok: true, target: string, via: string[] }} RoomTargetSuccess
 * @typedef {{ ok: false, error: string }} RoomTargetFailure
 */

/**
 * @param {unknown} input
 * @returns {RoomTargetSuccess | RoomTargetFailure}
 */
export function parseRoomTarget(input) {
  if (typeof input !== 'string') return FAILURE;
  const raw = input.trim();
  if (isJoinableTarget(raw)) return { ok: true, target: raw, via: [] };

  const playerLink = parsePlayerLink(raw);
  if (playerLink) return playerLink;

  const match = raw.match(MATRIX_TO_PATTERN);
  if (!match) return FAILURE;

  const [path, query = ''] = match[1].split('?');
  let target;
  try {
    target = decodeURIComponent(path.split('/')[0]);
  } catch {
    return FAILURE;
  }
  if (!isJoinableTarget(target)) return FAILURE;

  const via = new URLSearchParams(query).getAll('via').filter(Boolean);
  return { ok: true, target, via };
}
