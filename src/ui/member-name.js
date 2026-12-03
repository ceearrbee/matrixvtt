import { UNRESOLVED_USER_ID } from '../utils/constants.js';

/**
 * The room display name for a Matrix user, falling back to the localpart
 * of their ID when they have no member entry yet.
 *
 * @param {any} ui
 * @param {string | null | undefined} userId
 * @returns {string | null}
 */
export function memberDisplayName(ui, userId) {
  if (!userId) return null;
  const members = ui?.state?.roomMembers;
  const member = Array.isArray(members) ? members.find((m) => m.userId === userId) : null;
  if (member?.displayname) return member.displayname;
  return userId.match(/^@([^:]+):/)?.[1] ?? userId;
}

/**
 * The signed-in user's ID, or null while the widget host has not said who
 * that is, so a log entry never carries the stand-in as its sender.
 *
 * @param {any} ui
 * @returns {string | null}
 */
export function signedInUserId(ui) {
  const id = ui?.widgetManager?.userId;
  return id && id !== UNRESOLVED_USER_ID ? id : null;
}
