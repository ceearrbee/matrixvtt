/**
 * Utilities for the chat send flow.
 */

/**
 * Determine whether MatrixVTT shows a chat message to the given viewer.
 * Non-whisper messages are always shown. A whisper is an ordinary room
 * message, so this only declutters the log: any member can read it in
 * another Matrix app. A `vtt_visibility: 'gm'` roll is shown to its
 * sender and the GM.
 * @param {{ sender?: string, whisper_to?: string, vtt_visibility?: string }} msg
 * @param {string} myUserId
 * @param {boolean} [isGM]
 */
export function isWhisperVisible(msg, myUserId, isGM = false) {
  if (msg.vtt_visibility === 'gm') return msg.sender === myUserId || isGM;
  if (!msg.whisper_to) return true;
  return msg.sender === myUserId || msg.whisper_to === myUserId;
}

export function gmOnlyTag(msg) {
  if (msg.vtt_visibility !== 'gm') return '';
  const label = msg.vtt_gm_room ? 'GM only, private room' : 'GM only';
  return ` <span style="color:var(--color-text-tertiary)">[${label}]</span>`;
}

const FULL_MXID_RE = /^@[^:\s]+:\S+$/;

function localpartOf(userId) {
  const m = typeof userId === 'string' ? userId.match(/^@([^:]+):/) : null;
  return m ? m[1] : null;
}

/**
 * Resolve a `/w <target>` argument to a canonical `@user:server` MXID using
 * `roomMembers` (matching full ID, `@localpart`, bare localpart, or unique
 * displayname). Returns `{ userId }` or `{ error }`.
 */
export function resolveWhisperRecipient(target, roomMembers) {
  const raw = typeof target === 'string' ? target.trim() : '';
  if (!raw) return { error: 'Specify a whisper recipient.' };

  if (!Array.isArray(roomMembers)) {
    if (FULL_MXID_RE.test(raw)) return { userId: raw };
    return { error: `No room member matches "${raw}".` };
  }

  const exact = roomMembers.filter((m) => m?.userId === raw);
  if (exact.length === 1) return { userId: exact[0].userId };

  const clean = raw.startsWith('@') ? raw.slice(1) : raw;
  const cleanLower = clean.toLowerCase();

  if (!raw.includes(':')) {
    const byLocalpart = roomMembers.filter((m) => localpartOf(m?.userId)?.toLowerCase() === cleanLower);
    if (byLocalpart.length === 1) return { userId: byLocalpart[0].userId };
    if (byLocalpart.length > 1) {
      return { error: `Multiple room members match "${raw}". Use their full @user:server ID.` };
    }
  }

  const byDisplay = roomMembers.filter((m) => m?.displayname?.trim().toLowerCase() === cleanLower);
  if (byDisplay.length === 1) return { userId: byDisplay[0].userId };
  if (byDisplay.length > 1) {
    return { error: `Multiple room members match "${raw}". Use their full @user:server ID.` };
  }

  return { error: `No room member matches "${raw}".` };
}
