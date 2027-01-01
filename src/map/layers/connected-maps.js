/**
 * The connected maps beside the active one, under everything else on the
 * stage. In the Table look each is a sheet of paper with a shadow. In
 * Classic an outline sets it apart.
 */
import { effect } from '@preact/signals';
import Konva from 'konva';
import { TOKEN_LABEL_FONT } from '../theme-colors.js';
import { MAP_COLORS } from '../../utils/ui-constants.js';
import { isMobileViewport } from '../../ui/useIsMobile.js';
import { copiesOnShow, revealedInFog } from '../copies-on-show.js';
import { paperOf } from '../paper.js';
import { copySignature, paintCopyPicture } from './copy-picture.js';

const ACTIVE_LIFT = 1.4;
const ACTIVE_OUTLINE_PX = 4;
const COPY_OUTLINE_PX = 1.5;
const COPY_OUTLINE = 'rgba(255, 255, 255, 0.35)';
const NAME_PX = 14;
/** The name keeps clear of the pale rim of a sheet, which is 0.8 squares wide. */
const NAME_INSET_SQUARES = 0.8;
const NAME_INSET_PX = 8;

export function createConnectedMapsLayer(stage, mr) {
  const layer = new Konva.Layer({ listening: false });
  stage.add(layer);
  /** @type {Map<string, { sig: string, revealed: string[] | null, canvas: HTMLCanvasElement }>} */
  const pictures = new Map();
  let copies = [];

  layer.add(new Konva.Shape({
    listening: false,
    sceneFunc: (context) => paintConnectedMaps(context._context, mr, copies, pictures),
  }));

  function sync() {
    copies = copiesOnShow(mr);
    const paper = paperOf(mr);
    for (const id of pictures.keys()) if (!copies.some((c) => c.mapId === id)) pictures.delete(id);
    for (const copy of copies) {
      const sig = copySignature(mr, copy, paper);
      // The writers replace this list on every change, so a new one means new fog.
      const revealed = revealedInFog(mr, copy.mapId);
      const kept = pictures.get(copy.mapId);
      if (kept?.sig === sig && kept.revealed === revealed) continue;
      const repaint = () => { pictures.delete(copy.mapId); mr.requestRender?.(); };
      pictures.set(copy.mapId, { sig, revealed, canvas: paintCopyPicture(mr, copy, paper, repaint) });
    }
    layer.batchDraw();
  }

  const dispose = effect(sync);
  return { layer, dispose, sync };
}

/** @param {CanvasRenderingContext2D} ctx */
export function paintConnectedMaps(ctx, mr, copies, pictures) {
  const map = mr.state?.map;
  if (!map) return;
  const { width_cells: w, height_cells: h, cell_px: px } = map;
  const zoom = mr.zoom || 1;
  const paper = paperOf(mr);
  for (const copy of copies) {
    const { canvas } = pictures.get(copy.mapId) ?? {};
    if (!canvas) continue;
    ctx.save();
    ctx.translate(copy.x * px, copy.y * px);
    if (paper) {
      paper.drawSheetShadow(ctx, copy.w, copy.h, px, 1);
      paper.drawSheet(ctx, canvas, copy.w, copy.h, px);
    } else {
      ctx.drawImage(canvas, 0, 0, copy.w * px, copy.h * px);
      outline(ctx, copy.w * px, copy.h * px, COPY_OUTLINE, COPY_OUTLINE_PX / zoom);
    }
    ctx.restore();
    paintName(ctx, mr, copy, px, zoom);
  }
  if (paper) paper.drawSheetShadow(ctx, w, h, px, ACTIVE_LIFT);
  else if (copies.length > 0) outline(ctx, w * px, h * px, MAP_COLORS.INK, ACTIVE_OUTLINE_PX / zoom);
}

function outline(ctx, w, h, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(0, 0, w, h);
}

/** In the first corner of the copy that the map window shows. On a phone it goes to the foot, clear of the turn portraits. */
function paintName(ctx, mr, copy, px, zoom) {
  const view = mr.view;
  const inset = mr._colors?.mapSheet ? NAME_INSET_SQUARES * px + 4 / zoom : NAME_INSET_PX / zoom;
  const left = Math.max(copy.x * px, -mr.panX / zoom) + inset;
  const right = Math.min((copy.x + copy.w) * px - inset, (view.width - mr.panX - NAME_INSET_PX) / zoom);
  const top = Math.max(copy.y * px, -mr.panY / zoom) + inset;
  const bottom = Math.min((copy.y + copy.h) * px, (view.height - mr.panY) / zoom) - inset;
  const size = NAME_PX / zoom;
  if (right <= left || bottom - top < size) return;
  ctx.save();
  ctx.font = `600 ${size}px ${TOKEN_LABEL_FONT}`;
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = MAP_COLORS.INK;
  ctx.fillText(shortened(ctx, copy.map.name || 'Untitled map', right - left), left, isMobileViewport() ? bottom - size : top);
  ctx.restore();
}

/** The text, cut with an ellipsis where it is wider than `width`. */
function shortened(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 0 && ctx.measureText(`${text.slice(0, end)}…`).width > width) end--;
  return end > 0 ? `${text.slice(0, end).trimEnd()}…` : '';
}
