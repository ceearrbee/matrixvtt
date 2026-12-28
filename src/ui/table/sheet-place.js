import { gridTypeOf } from '../../utils/grid-coords.js';
import { getTokenRadius, tokenCentre } from '../../map/token-geometry.js';

const GAP = 16;

/**
 * Beside the token, on the side where the sheet hides less of it. Without a token, at the right edge.
 * @param {{ width: number }} panel
 * @param {{ left: number, right: number, top: number }} room
 * @param {{ x: number, y: number, r: number } | null} token
 */
export function sheetPlace(panel, room, token) {
  const atRight = room.right - panel.width;
  if (!token) return { x: atRight, y: room.top };
  const after = token.x + token.r + GAP;
  const before = token.x - token.r - GAP - panel.width;
  const isRightBetter = after - atRight <= Math.max(0, room.left - before);
  return { x: isRightBetter ? Math.min(after, atRight) : Math.max(before, room.left), y: room.top };
}

/** Where the selected token is in the window, or null when it is not on the open map. */
export function selectedTokenPlace(ui) {
  const { state, mapRenderer } = ui;
  const token = state.tokens?.get?.(state.selectedToken);
  const host = mapRenderer?.host?.getBoundingClientRect();
  if (!token || !host || token.map_id !== state.map?.id) return null;
  const centre = tokenCentre(state.map, token, gridTypeOf(state));
  if (!centre) return null;
  const { zoom, panX, panY } = mapRenderer;
  return {
    x: host.left + panX + centre.x * zoom,
    y: host.top + panY + centre.y * zoom,
    r: getTokenRadius(token, state.map.cell_px || 40) * zoom,
  };
}
