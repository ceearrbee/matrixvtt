/**
 * Closing whichever drawer is open.
 *
 * Reports whether it did anything, so a keyboard handler can leave the
 * press alone when there was nothing to close rather than swallowing
 * an Escape something else wanted.
 */

import { openIconRailDrawerSignal } from '../state/ui-signals.js';

const extraClosers = new Set();

/** Register a shell overlay closer (e.g. Table fog strip) for global Escape. */
export function registerOverlayCloser(fn) {
  extraClosers.add(fn);
  return () => { extraClosers.delete(fn); };
}

export function closeOpenDrawer() {
  // The newest lies on top, so it goes first.
  for (const fn of [...extraClosers].reverse()) {
    if (fn()) return true;
  }
  if (!openIconRailDrawerSignal.value) return false;
  openIconRailDrawerSignal.value = null;
  return true;
}
