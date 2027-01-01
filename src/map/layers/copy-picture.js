/**
 * The faded picture of a connected map: its background and image layers,
 * without tokens, walls or pins, and for a player under its own fog. It is painted once to a small canvas and
 * again only when something in it changes.
 */
import { resolveBackgroundSource } from '../background-source.js';
import { generatedSignature, getGeneratedCanvas } from '../generators/cache.js';
import { builtinTileUrl } from '../../utils/builtin-backgrounds.js';
import { MAP_COLORS } from '../../utils/ui-constants.js';
import { revealedInFog } from '../copies-on-show.js';
import { parseRevealedCells } from '../fog-cells.js';
import { drawsGmView } from '../view-as-player.js';
import { copyImage, getOrLoadImage, isLoaded } from './image-cache.js';
import { paintCreases } from './map-edge.js';

const MAX_PX_PER_SQUARE = 48;
const MAX_SIDE_PX = 1700;
const GM_LAYER_OPACITY = 0.2;
const CREASE_SQUARES = 0.18;

/** Darkened by `dim`, with this share of its colour left. */
const ON_TABLE = { dim: 0.35, colour: 0.75 };
const IN_CLASSIC = { dim: 0.45, colour: 0.35 };
const SHADE = '8, 10, 16';
/** Paper is lighter than print, so it takes less of the same darkness. */
const PAPER_SHARE = 0.7;

function sourcesOf(mr, map) {
  const { fill, layers } = resolveBackgroundSource(map);
  const gm = drawsGmView(mr);
  return {
    fill,
    tile: fill.kind === 'tile' ? getOrLoadImage(mr, builtinTileUrl(fill.tile)) : null,
    layers: layers.filter((l) => l.visible && (gm || !l.gm_only)).map((l) => ({ layer: l, img: copyImage(mr, l) })),
  };
}

/** Changes whenever the picture would, its fog aside. */
export function copySignature(mr, { map }, paper) {
  const { fill, tile, layers } = sourcesOf(mr, map);
  return JSON.stringify([
    map.width_cells, map.height_cells, map.cell_px, map.grid_offset_x, map.grid_offset_y,
    fill, generatedSignature(map), isLoaded(tile), layers.map(({ layer, img }) => [layer, isLoaded(img)]),
    mr._colors?.mapFloor, mr._colors?.mapSheet, !!paper, mr._colors?.fog, drawsGmView(mr),
  ]);
}

/** `onChange` runs when a texture that was still loading has landed. */
export function paintCopyPicture(mr, { mapId, map, w, h }, paper, onChange) {
  const k = Math.min(MAX_PX_PER_SQUARE, MAX_SIDE_PX / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const { dim, colour } = mr._colors?.mapSheet ? ON_TABLE : IN_CLASSIC;

  ctx.scale(k / map.cell_px, k / map.cell_px);
  paintBackground(ctx, mr, map, k, onChange);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const revealed = revealedInFog(mr, mapId);
  if (revealed) paintFog(ctx, mr, revealed, canvas.width / w, canvas.height / h);
  ctx.globalCompositeOperation = 'saturation';
  ctx.fillStyle = `rgba(128, 128, 128, ${1 - colour})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(${SHADE}, ${dim})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!paper) return canvas;
  paintCreases(ctx, mr._colors, canvas.width, canvas.height, CREASE_SQUARES * k);
  return withPaper(canvas, paper, paper.paperSheet(mapId, w, h, mr._colors.mapSheet), { w, h, k, dim: dim * PAPER_SHARE });
}

function paintBackground(ctx, mr, map, k, onChange) {
  const { fill, tile, layers } = sourcesOf(mr, map);
  const w = map.width_cells * map.cell_px;
  const h = map.height_cells * map.cell_px;
  const generated = fill.kind === 'generated' ? getGeneratedCanvas(mr, { ...map, cell_px: Math.round(k) }, onChange) : null;
  ctx.fillStyle = mr._colors?.mapFloor || MAP_COLORS.MAP_FLOOR;
  ctx.fillRect(0, 0, w, h);
  if (generated) ctx.drawImage(generated, 0, 0, w, h);
  if (isLoaded(tile)) {
    ctx.save();
    ctx.scale(fill.scale, fill.scale);
    ctx.fillStyle = ctx.createPattern(tile, 'repeat');
    ctx.fillRect(0, 0, w / fill.scale, h / fill.scale);
    ctx.restore();
  }
  for (const { layer, img } of layers) {
    if (!isLoaded(img)) continue;
    ctx.globalAlpha = layer.gm_only ? GM_LAYER_OPACITY : layer.opacity ?? 1;
    ctx.drawImage(img, -(map.grid_offset_x || 0), -(map.grid_offset_y || 0), w, h);
  }
  ctx.globalAlpha = 1;
}

/** Whole pixels, or the seams between revealed squares would show as lines. */
function paintFog(ctx, mr, revealed, kx, ky) {
  ctx.beginPath();
  ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const [col, row] of parseRevealedCells(revealed)) {
    const [left, top] = [Math.round(col * kx), Math.round(row * ky)];
    ctx.rect(left, top, Math.round((col + 1) * kx) - left, Math.round((row + 1) * ky) - top);
  }
  ctx.fillStyle = mr._colors?.fog || 'rgba(0, 0, 0, 1)';
  ctx.fill('evenodd');
}

/** The picture under its own sheet, on a canvas that also holds the bare rim. */
function withPaper(picture, paper, sheet, { w, h, k, dim }) {
  const rim = paper.MARGIN * k;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width + 2 * rim);
  canvas.height = Math.round(picture.height + 2 * rim);
  const ctx = canvas.getContext('2d');
  ctx.translate(rim, rim);
  paper.drawSheet(ctx, sheet, w, h, k);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = `rgba(${SHADE}, ${dim})`;
  ctx.fillRect(-rim, -rim, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(picture, 0, 0);
  return canvas;
}
