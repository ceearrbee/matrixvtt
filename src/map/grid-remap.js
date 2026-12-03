/**
 * Where everything placed on a map goes when calibration moves the image
 * and the grid. Pixel positions follow x' = (x + oldOffset) * scale -
 * newOffset. Positions in squares move by their centre: the square the
 * centre now falls in. Pure: no state, no Konva.
 */

const round2 = (n) => Math.round(n * 100) / 100;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function makeRemap(map, patch) {
  const oldPx = map.cell_px;
  const newPx = patch.cell_px;
  const oldOffX = map.grid_offset_x || 0;
  const oldOffY = map.grid_offset_y || 0;
  const scaleX = (patch.width_cells * newPx) / (map.width_cells * oldPx);
  const scaleY = (patch.height_cells * newPx) / (map.height_cells * oldPx);
  const meanScale = (scaleX + scaleY) / 2;
  const px = (x) => (x + oldOffX) * scaleX - patch.grid_offset_x;
  const py = (y) => (y + oldOffY) * scaleY - patch.grid_offset_y;

  /** A centre or vertex given in old squares, as a position in new squares. */
  const squares = (col, row, span) => ({
    col: px((col + span / 2) * oldPx) / newPx - span / 2,
    row: py((row + span / 2) * oldPx) / newPx - span / 2,
  });

  return {
    point: (p) => ({ x: round2(px(p.x)), y: round2(py(p.y)) }),
    length: (l) => round2(l * meanScale),
    /** Top-left square of a token or pin of `size` squares, kept inside the map. */
    cell(col, row, size = 1) {
      const at = squares(col, row, size);
      return {
        col: clamp(Math.round(at.col), 0, Math.max(0, patch.width_cells - size)),
        row: clamp(Math.round(at.row), 0, Math.max(0, patch.height_cells - size)),
      };
    },
    /** A grid vertex, which templates use for their origin. */
    vertex(col, row) {
      return {
        col: clamp(Math.round(px(col * oldPx) / newPx), 0, patch.width_cells),
        row: clamp(Math.round(py(row * oldPx) / newPx), 0, patch.height_cells),
      };
    },
    /** A distance in squares, rescaled to the new square size. */
    squareLength: (n) => Math.max(1, Math.round((n * oldPx * meanScale) / newPx)),
    /** Revealed squares of the new grid: those whose centre sat in a revealed old square. */
    fogCells(revealed) {
      const was = new Set(revealed);
      const out = [];
      for (let r = 0; r < patch.height_cells; r++) {
        const oldRow = Math.floor((((r + 0.5) * newPx + patch.grid_offset_y) / scaleY - oldOffY) / oldPx);
        for (let c = 0; c < patch.width_cells; c++) {
          const oldCol = Math.floor((((c + 0.5) * newPx + patch.grid_offset_x) / scaleX - oldOffX) / oldPx);
          if (was.has(`${oldCol},${oldRow}`)) out.push(`${c},${r}`);
        }
      }
      return out;
    },
  };
}

export const remapWall = (wall, m) => ({ ...wall, p1: m.point(wall.p1), p2: m.point(wall.p2) });

export const remapLight = (light, m) => ({
  ...light, ...m.point(light), radius_px: m.length(light.radius_px),
});

export function remapDrawing(stroke, m) {
  if (Array.isArray(stroke.points)) return { ...stroke, points: stroke.points.map(m.point) };
  const at = m.point(stroke);
  if (stroke.type === 'rect') {
    return { ...stroke, ...at, w: m.length(stroke.w), h: m.length(stroke.h) };
  }
  if (stroke.type === 'circle') return { ...stroke, ...at, r: m.length(stroke.r) };
  return stroke;
}

export function remapToken(token, m) {
  const moved = { ...token, ...m.cell(token.col, token.row, token.size || 1) };
  if (typeof token.x === 'number' && typeof token.y === 'number') Object.assign(moved, m.point(token));
  return moved;
}

export const remapPin = (pin, m) => ({ ...pin, ...m.cell(pin.col, pin.row, 1) });

export function remapTemplate(template, m) {
  const moved = { ...template, origin: m.vertex(template.origin?.col ?? 0, template.origin?.row ?? 0) };
  for (const key of ['radius', 'length', 'width']) {
    if (typeof template[key] === 'number') moved[key] = m.squareLength(template[key]);
  }
  return moved;
}
