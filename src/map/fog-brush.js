/**
 * Which fog cells a brush covers. Pure: no renderer, no state.
 */

/**
 * Cell keys ("col,row") whose centres lie within half the brush width
 * of the point, clamped to the map. Size 1 is the cell under the point.
 */
export function cellsUnderBrush(point, sizeCells, map) {
  const px = map.cell_px;
  const col = Math.floor(point.x / px);
  const row = Math.floor(point.y / px);
  const reach = Math.ceil(sizeCells / 2);
  const radius = (sizeCells / 2) * px;
  const cells = [];
  for (let r = row - reach; r <= row + reach; r++) {
    for (let c = col - reach; c <= col + reach; c++) {
      if (c < 0 || r < 0 || c >= map.width_cells || r >= map.height_cells) continue;
      const own = c === col && r === row;
      const distance = Math.hypot((c + 0.5) * px - point.x, (r + 0.5) * px - point.y);
      if (own || distance <= radius) cells.push(`${c},${r}`);
    }
  }
  return cells;
}
