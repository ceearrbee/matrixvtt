/** What a look puts at the edge of the map: its paper and folds, or a border. */
import { paperOf } from '../paper.js';

const CREASES = [0.25, 0.5, 0.75];
const CREASE_WIDTH_PX = 9;

export function paintMapEdge(ctx, mr) {
  const map = mr.state?.map;
  const { mapSheet, edgeBorder } = mr._colors ?? {};
  if (!map || (!mapSheet && !edgeBorder)) return;
  const zoom = mr.zoom || 1;
  const w = map.width_cells * map.cell_px;
  const h = map.height_cells * map.cell_px;
  paintCreases(ctx, mr._colors, w, h, CREASE_WIDTH_PX / zoom);
  paintActiveSheet(ctx, mr);
  if (edgeBorder && !mapSheet) {
    ctx.strokeStyle = edgeBorder;
    ctx.lineWidth = 1 / zoom;
    ctx.strokeRect(0, 0, w, h);
  }
}

/** The worn paper of the active map. The fog layer paints it again over the fog. */
export function paintActiveSheet(ctx, mr) {
  const map = mr.state?.map;
  const paper = map && paperOf(mr);
  if (!paper) return;
  const { width_cells: w, height_cells: h, cell_px: px } = map;
  paper.drawSheet(ctx, paper.paperSheet(mr.state.activeMapId, w, h, mr._colors.mapSheet), w, h, px);
}

/** Where the map was folded: each crease is lit on one slope and shaded on the other. */
export function paintCreases(ctx, { creaseLight, creaseDark }, w, h, reach) {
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
