/**
 * Single source of truth for converting a token's (col, row)
 * integer coordinates into a pixel centre on the map canvas. Used by both
 * render passes and hit-testing so click-to-select works regardless of grid
 * orientation.
 *
 * Pointy-top hex: rows are staggered. Odd rows shifted right by dx/2.
 * Flat-top  hex: columns are staggered. Odd columns shifted down by dy/2.
 * Square: the simple `(col + 0.5) * cell_px` case.
 *
 * Hex math mirrors `_renderHexGrid` in `src/map/Rendering.js`.
 */

const SQRT3 = Math.sqrt(3);

/**
 * @param {{cell_px?: number}} map - the active room map; `cell_px` is the hex
 *   outer radius on hex grids and the square side length on square grids.
 * @param {number} col
 * @param {number} row
 * @param {string} [gridType='square'] - 'square' | 'hex_pointy' | 'hex_flat'
 * @returns {{x: number, y: number}} pixel centre
 */
export function cellToPixel(map, col, row, gridType = 'square') {
  const size = Number.isFinite(map?.cell_px) ? map.cell_px : 40;
  const c = Number.isFinite(col) ? col : 0;
  const r = Number.isFinite(row) ? row : 0;
  if (gridType === 'hex_pointy') {
    const dx = SQRT3 * size;
    const dy = 1.5 * size;
    return { x: c * dx + (r % 2 === 1 ? dx / 2 : 0), y: r * dy + size };
  }
  if (gridType === 'hex_flat') {
    const dx = 1.5 * size;
    const dy = SQRT3 * size;
    return { x: c * dx + size, y: r * dy + (c % 2 === 1 ? dy / 2 : 0) };
  }
  // square default
  return { x: (c + 0.5) * size, y: (r + 0.5) * size };
}

/** The cell under a pixel, the inverse of `cellToPixel`: on a hex map the one with the nearest centre. */
export function pixelToCell(map, x, y, gridType = 'square') {
  const size = Number.isFinite(map?.cell_px) ? map.cell_px : 40;
  if (gridType !== 'hex_pointy' && gridType !== 'hex_flat') return { col: Math.floor(x / size), row: Math.floor(y / size) };
  const [dx, dy] = gridType === 'hex_pointy' ? [SQRT3 * size, 1.5 * size] : [1.5 * size, SQRT3 * size];
  const near = { col: Math.max(0, Math.round(x / dx)), row: Math.max(0, Math.round(y / dy)) };
  let best = { ...near, off: Infinity };
  for (let col = Math.max(0, near.col - 1); col <= near.col + 1; col++) {
    for (let row = Math.max(0, near.row - 1); row <= near.row + 1; row++) {
      const centre = cellToPixel(map, col, row, gridType);
      const off = Math.hypot(centre.x - x, centre.y - y);
      if (off < best.off) best = { col, row, off };
    }
  }
  return { col: best.col, row: best.row };
}

/**
 * The grid shape in play: the room setting, else square. The room
 * setting is the one source. Maps once saved a `grid_type` of their own,
 * always 'square' from the old form, so reading it would flip a hex room
 * to square; those values are ignored. Every reader goes through here.
 * @param {{ settings?: { grid_type?: string } | null } | null | undefined} state
 */
export function gridTypeOf(state) {
  return state?.settings?.grid_type || 'square';
}
