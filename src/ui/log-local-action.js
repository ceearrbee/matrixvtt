/**
 * When no announcement went out, nothing echoes back, so this client logs
 * the row with its action (a result card) and floats it itself.
 */

import { esc } from '../utils/domHelpers.js';
import { LOG_KINDS } from '../utils/constants.js';

/** Tells the room what a person did, with **bold** names. The sender's own message is not echoed into their log, so it gets a row here. */
export function tellRoom(ui, text) {
  ui._log?.(LOG_KINDS.NOTE, esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'));
  return ui.chat?.announceMessage?.(text);
}

export function logLocalAction(ui, kind, html, action) {
  ui._log(kind, html, { action });
  ui.mapRenderer?.showActionFloat?.(action);
}
