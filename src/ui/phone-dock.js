/**
 * Rules for the phone dock: on a phone everyone lands on the map, with
 * chat and dice in a bottom sheet instead of a pane of their own.
 * Pure, so the shell and the unread counter ask the same questions.
 */

/** Pixels a drag on the handle must travel to count as a swipe, not a tap. */
export const SWIPE_MIN_PX = 24;

/** The dock is on for every role on a phone; the tab bar still reaches the other panes. */
export function phoneDockActive({ isMobile }) {
  return isMobile === true;
}

/** 'map' when the dock should open on the map, null to leave the pane alone. */
export function defaultPhonePane({ dock, hasMap, chosen }) {
  return dock && hasMap && !chosen ? 'map' : null;
}

/** 'expand' for an upward drag, 'collapse' for a downward one, null for a tap. */
export function swipeIntent(startY, endY) {
  const dy = endY - startY;
  if (dy <= -SWIPE_MIN_PX) return 'expand';
  if (dy >= SWIPE_MIN_PX) return 'collapse';
  return null;
}

/**
 * Whether chat lines are on screen, so new ones count as read. `beside` is
 * false where the map pane shows no chat: the Table look with a map down.
 * `story` is false while the Table notebook shows its Journal page.
 */
export function isChatShowing({ isMobile, pane, beside = true, story = true }) {
  if (!story) return false;
  if (!isMobile) return true;
  return pane === 'chat' || (beside && pane === 'map');
}
