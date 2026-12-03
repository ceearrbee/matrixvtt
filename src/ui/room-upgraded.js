import { renderFatalError } from '../utils/appErrorView.js';

/**
 * Build the VTT_EVENTS.ROOM_UPGRADED listener both entry points use: it
 * replaces the app with a notice naming the replacement room and, when the
 * mode can act on it, one button that does.
 *
 * @param {() => HTMLElement | null} getMount
 * @param {{ hint: string, actionLabel?: string, onAction?: (roomId: string) => void }} options
 * @returns {(e: Event) => void}
 */
export function roomUpgradedHandler(getMount, { hint, actionLabel = null, onAction = null }) {
  return (e) => {
    const replacementRoomId = /** @type {CustomEvent} */ (e).detail?.replacementRoomId;
    const canAct = Boolean(replacementRoomId && actionLabel && onAction);
    renderFatalError(getMount(), {
      title: 'Room upgraded',
      lines: replacementRoomId && !canAct ? [replacementRoomId] : [],
      hint,
      actionLabel: canAct ? actionLabel : null,
    }, () => onAction(replacementRoomId));
  };
}
