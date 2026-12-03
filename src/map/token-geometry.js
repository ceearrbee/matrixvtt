/**
 * Pure geometry helpers for tokens.
 */

import { cellToPixel } from '../utils/grid-coords.js';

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
