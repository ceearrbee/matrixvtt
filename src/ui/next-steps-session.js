/**
 * Session-only state for the next-steps row. Nothing here reaches
 * storage, so a reload brings the checklist back and a hidden row is
 * never lost for good. Both lists are keyed by user id so two accounts
 * in one page session keep their own.
 */
import { signal } from '@preact/signals';

const dismissedUsers = signal(/** @type {string[]} */ ([]));
const askedRooms = signal(/** @type {string[]} */ ([]));

const keyOf = (id) => id ?? '';

export function isNextStepsDismissed(userId) {
  return dismissedUsers.value.includes(keyOf(userId));
}

export function dismissNextSteps(userId) {
  if (!isNextStepsDismissed(userId)) dismissedUsers.value = [...dismissedUsers.value, keyOf(userId)];
}

export function showNextStepsAgain(userId) {
  dismissedUsers.value = dismissedUsers.value.filter((id) => id !== keyOf(userId));
}

export function hasAskedGm(userId, roomId) {
  return askedRooms.value.includes(`${keyOf(userId)}|${keyOf(roomId)}`);
}

export function markAskedGm(userId, roomId) {
  if (!hasAskedGm(userId, roomId)) askedRooms.value = [...askedRooms.value, `${keyOf(userId)}|${keyOf(roomId)}`];
}
