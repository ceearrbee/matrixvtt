/**
 * The optional trail between the two pins of a link: worn ink on both sheets
 * in the Table look, a thin dashed line in Classic. It lies over the grid,
 * so tokens and fog cover it.
 */
import { pinsSignal } from '../../state/signals.js';
import { TOKEN_COLORS } from '../../utils/ui-constants.js';
import { destinationOf, showsTrail, travelPinsOn } from '../actions/pin-travel.js';
import { copiesOnShow, revealedInFog } from '../copies-on-show.js';
import { parseRevealedCells } from '../fog-cells.js';
import { paperOf } from '../paper.js';

const LINE_OPACITY = 0.45;
const LINE_PX = 1.5;
const LINE_DASH_PX = [8, 6];
const LINE_END_PX = 6;
/** Farther out than any map reaches. */
const FAR_PX = 1e6;

export function paintLinkTrails(ctx, mr) {
  const map = mr.state?.map;
  if (!map) return;
  const pins = pinsSignal.value;
  const doors = travelPinsOn(pins, mr.state.activeMapId).filter((pin) => showsTrail(pins, pin));
  if (doors.length === 0) return;
  const px = map.cell_px;
  const paper = paperOf(mr);
  for (const copy of copiesOnShow(mr)) {
    for (const pin of doors) {
      const door = destinationOf(pins, pin);
      if (door.map_id !== copy.mapId) continue;
      const from = { x: pin.col + 0.5, y: pin.row + 0.5 };
      const to = { x: copy.x + door.col + 0.5, y: copy.y + door.row + 0.5 };
      ctx.save();
      clipToSeen(ctx, copy, revealedInFog(mr, copy.mapId), px);
      if (paper) paper.drawInkTrail(ctx, from, to, { w: map.width_cells, h: map.height_cells }, copy, px);
      else if (!mr._colors?.mapSheet) drawLine(ctx, from, to, pin.color || TOKEN_COLORS.PIN_DEFAULT, px, 1 / (mr.zoom || 1));
      ctx.restore();
    }
  }
}

/** Leaves out the squares of the copy that its fog hides. */
function clipToSeen(ctx, copy, revealed, px) {
  if (!revealed) return;
  ctx.beginPath();
  ctx.rect(-FAR_PX, -FAR_PX, 2 * FAR_PX, 2 * FAR_PX);
  ctx.rect(copy.x * px, copy.y * px, copy.w * px, copy.h * px);
  for (const [col, row] of parseRevealedCells(revealed)) {
    if (col < copy.w && row < copy.h) ctx.rect((copy.x + col) * px, (copy.y + row) * px, px, px);
  }
  ctx.clip('evenodd');
}

function drawLine(ctx, from, to, color, px, unit) {
  ctx.globalAlpha = LINE_OPACITY;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = LINE_PX * unit;
  ctx.setLineDash(LINE_DASH_PX.map((n) => n * unit));
  ctx.beginPath();
  ctx.moveTo(from.x * px, from.y * px);
  ctx.lineTo(to.x * px, to.y * px);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(to.x * px, to.y * px, LINE_END_PX * unit, 0, Math.PI * 2);
  ctx.fill();
}
