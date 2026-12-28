/**
 * Pure geometry helpers for tokens.
 */

import { cellToPixel, pixelToCell } from '../utils/grid-coords.js';

export function getTokenRadius(token, cellSize) {
  const size = token?.size || 1;
  if (size === 1) return cellSize * 0.375;
  return (size * cellSize) / 2 - 2;
}

/**
 * Pixel centre of a token on the map, or null when it has no grid position.
 * A token larger than one cell is centred on its bounding box.
 */
export function tokenCentre(map, token, gridType = 'square') {
  if (!map || typeof token?.col !== 'number' || typeof token?.row !== 'number') return null;
  const size = token.size || 1;
  if (size === 1) return cellToPixel(map, token.col, token.row, gridType);
  const cellPx = map.cell_px || 40;
  return { x: (token.col + size / 2) * cellPx, y: (token.row + size / 2) * cellPx };
}

/** The cell a token takes when its centre is put at a point, kept on the map. */
export function cellForToken(token, map, gridType, x, y) {
  const size = token.size || 1;
  const { col, row } = size === 1
    ? pixelToCell(map, x, y, gridType)
    : { col: Math.round(x / map.cell_px - size / 2), row: Math.round(y / map.cell_px - size / 2) };
  const keep = (n, cells) => Math.max(0, Math.min(n, cells - size));
  return { col: keep(col, map.width_cells), row: keep(row, map.height_cells) };
}
