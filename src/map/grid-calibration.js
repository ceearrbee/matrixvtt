/**
 * Grid calibration math. The GM drags a box over one square of the map
 * image; the box gives the cell size, and its corner gives how far the
 * image's own grid starts from the map's top-left corner. Pure: no
 * Konva, no state.
 */

import { MAP_BOUNDS } from '../utils/schemas/world.js';

const clamp = (value, { min, max }) => Math.min(max, Math.max(min, value));

/** Wrap an offset into [0, size) in whole pixels. */
export function normaliseOffset(value, size) {
  if (!Number.isFinite(value) || !(size > 0)) return 0;
  return ((Math.round(value) % size) + size) % size;
}

function squareOf(box) {
  const side = Math.round((Math.abs(box.x2 - box.x1) + Math.abs(box.y2 - box.y1)) / 2);
  return {
    side,
    cellPx: clamp(side, MAP_BOUNDS.cellPx),
    left: Math.min(box.x1, box.x2),
    top: Math.min(box.y1, box.y2),
  };
}

/** The grid the box describes, in the map's current pixels. Drives the live preview. */
export function boxToGrid(box) {
  const { cellPx, left, top } = squareOf(box);
  return { cellPx, offsetX: normaliseOffset(left, cellPx), offsetY: normaliseOffset(top, cellPx) };
}

const MAX_STRETCH = 0.01;

const refuse = (message) => ({ ok: false, message });

/**
 * What applying the box would do to the map, or why it cannot.
 *
 * The image is stretched to width * cell size, so changing the cell size
 * alone would rescale the image under the grid. The cell counts change
 * with it to keep the image the size it is now. Counts are whole
 * numbers, so a box that does not divide the map evenly would stretch
 * the image; past 1%, or past the size limits, it is refused rather than
 * rounded or clamped into a map that no longer matches its picture.
 */
export function calibrationPlan(map, box) {
  const { side, cellPx, left, top } = squareOf(box);
  if (side < MAP_BOUNDS.cellPx.min || side > MAP_BOUNDS.cellPx.max) {
    return refuse(`A square must be between ${MAP_BOUNDS.cellPx.min} and ${MAP_BOUNDS.cellPx.max} pixels wide. Your box is ${side} px.`);
  }
  const wasWidth = map.width_cells * map.cell_px;
  const wasHeight = map.height_cells * map.cell_px;
  const width = Math.round(wasWidth / cellPx);
  const height = Math.round(wasHeight / cellPx);
  const { max } = MAP_BOUNDS.cells;
  if (width > max || width < 1) return refuse(`That grid would be ${width} squares across. The limit is ${max}.`);
  if (height > max || height < 1) return refuse(`That grid would be ${height} squares down. The limit is ${max}.`);
  const scaleX = (width * cellPx) / wasWidth;
  const scaleY = (height * cellPx) / wasHeight;
  const stretch = Math.max(Math.abs(scaleX - 1), Math.abs(scaleY - 1));
  if (stretch > MAX_STRETCH) {
    const percent = Math.round(stretch * 1000) / 10;
    return refuse(`A ${cellPx} px square does not fit the map evenly: the grid would stretch it by ${percent}%. Try a different box.`);
  }
  return {
    ok: true,
    cellPx,
    width,
    height,
    patch: {
      cell_px: cellPx,
      width_cells: width,
      height_cells: height,
      grid_offset_x: normaliseOffset((left + (map.grid_offset_x || 0)) * scaleX, cellPx),
      grid_offset_y: normaliseOffset((top + (map.grid_offset_y || 0)) * scaleY, cellPx),
    },
  };
}
