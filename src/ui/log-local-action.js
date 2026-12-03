/**
 * When no announcement went out, nothing echoes back, so this client logs
 * the row with its action (a result card) and floats it itself.
 */

export function logLocalAction(ui, kind, html, action) {
  ui._log(kind, html, { action });
  ui.mapRenderer?.showActionFloat?.(action);
}
