/** What a look puts at the edge of the map: the board it lies on, its folds and a border. */
import { getOrLoadImage, isLoaded } from './image-cache.js';

const CREASES = [0.25, 0.5, 0.75];
const CREASE_WIDTH_PX = 9;

// The board's picture holds 3 px for each px on the screen. Its shadow lies
// around it, and the board itself shows EDGE_PX wide around the map.
const DENSITY = 3;
const EDGE_PX = 5;
const SHADOW_PX = { left: 24, top: 18, right: 36, bottom: 44 };

export function paintMapEdge(ctx, mr) {
  const map = mr.state?.map;
  const { mapBoard, edgeBorder } = mr._colors ?? {};
  if (!map || (!mapBoard && !edgeBorder)) return;
  const zoom = mr.zoom || 1;
  const w = map.width_cells * map.cell_px;
  const h = map.height_cells * map.cell_px;
  const board = getOrLoadImage(mr, mapBoard);
  if (isLoaded(board)) paintBoard(ctx, board, w, h, zoom);
  paintCreases(ctx, mr._colors, w, h, CREASE_WIDTH_PX / zoom);
  if (edgeBorder) {
    ctx.strokeStyle = edgeBorder;
    ctx.lineWidth = 1 / zoom;
    ctx.strokeRect(0, 0, w, h);
  }
}

/** The four corners keep their shape, and the four sides stretch along the map. */
function paintBoard(ctx, board, w, h, zoom) {
  const columns = spans(board.naturalWidth, w, SHADOW_PX.left + EDGE_PX, SHADOW_PX.right + EDGE_PX, zoom);
  const rows = spans(board.naturalHeight, h, SHADOW_PX.top + EDGE_PX, SHADOW_PX.bottom + EDGE_PX, zoom);
  columns.forEach((x, i) => rows.forEach((y, j) => {
    const isUnderTheMap = i === 1 && j === 1;
    if (!isUnderTheMap) ctx.drawImage(board, x.from, y.from, x.length, y.length, x.to, y.to, x.size, y.size);
  }));
}

/** Along one direction: the piece before the map, the one beside it, and the one after it. */
function spans(pictureLength, mapLength, before, after, zoom) {
  const first = before * DENSITY;
  const last = after * DENSITY;
  return [
    { from: 0, length: first, to: -before / zoom, size: before / zoom },
    { from: first, length: pictureLength - first - last, to: 0, size: mapLength },
    { from: pictureLength - last, length: last, to: mapLength, size: after / zoom },
  ];
}

/** Where the map was folded: each crease is lit on one slope and shaded on the other. */
function paintCreases(ctx, { creaseLight, creaseDark }, w, h, reach) {
  if (!creaseLight || !creaseDark) return;
  const crease = (x, y, dx, dy) => {
    const slope = ctx.createLinearGradient(x, y, x + dx, y + dy);
    slope.addColorStop(0, 'transparent');
    slope.addColorStop(0.5, creaseLight);
    slope.addColorStop(0.5, creaseDark);
    slope.addColorStop(1, 'transparent');
    ctx.fillStyle = slope;
    ctx.fillRect(x, y, dx || w, dy || h);
  };
  for (const at of CREASES) crease(w * at - reach, 0, 2 * reach, 0);
  crease(0, h / 2 - reach, 0, 2 * reach);
}
