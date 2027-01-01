/** A GM moves everyone's view to a place on the map. It is a ping that asks for more, so older clients show the ping. */

/** Only where players can follow: a GM can be looking at another map. */
export const canBringEveryone = (state) => !!state.isGM?.() && !!state.activeMapId && state.activeMapId === state.roomMapId;

export function bringEveryoneTo(mr, x, y) {
  mr.broadcastPing(x, y, undefined, { focus: true });
}

/** To the middle of what the GM looks at. */
export function bringEveryoneToView(mr) {
  const { width_cells: w, height_cells: h, cell_px: px } = mr.state.map;
  const inside = (n, max) => Math.max(0, Math.min(max, n));
  bringEveryoneTo(mr,
    inside((mr.view.width / 2 - mr.panX) / mr.zoom, w * px),
    inside((mr.view.height / 2 - mr.panY) / mr.zoom, h * px));
}
