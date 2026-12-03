/**
 * Konva fog + vision mask layer.
 *
 * Two shapes stacked, vision first so its eraser never reaches the fog:
 *
 *   1. Fog-of-war mask - a single Konva.Shape that fills the map rect
 *      and cuts holes for revealed cells via an evenodd sub-path (the
 *      same trick the Canvas2D implementation used). Layer opacity
 *      differentiates GM (~0.45, see-through) from players (1.0).
 *   2. Vision mask - non-GM-only darkness plus an optional darkvision
 *      annulus, both clipped by sight-blocking walls via shadow quads
 *      (one clip per wall, so overlapping shadows cannot cancel).
 *
 * Both shapes use `sceneFunc` + the underlying Canvas2D context so the
 * path logic from the legacy renderer translates verbatim.
 */

import { effect } from '@preact/signals';
import Konva from 'konva';
import { tablePhaseSignal } from '../../state/ui-signals.js';
import {
  fogSignal, tokensSignal, wallsSignal, settingsSignal, activeMapIdSignal, mapsSignal,
  lightsSignal,
} from '../../state/signals.js';
import { FOG_MODES } from '../../utils/ui-constants.js';
import { UI_MODES } from '../../utils/constants.js';
import { lightsAsVisionOrigins } from '../vision-light.js';
import { parseRevealedCells, createRevealedCellsCache } from '../fog-cells.js';
import { drawsGmView } from '../view-as-player.js';

const SHADOW_EXTEND = 10000;
const DARKNESS_FILL = 'rgba(0, 0, 0, 0.85)';
const DARKVISION_TINT = 'rgba(70, 110, 160, 0.45)';

export function createFogLayer(stage, mr) {
  const layer = new Konva.Layer({ listening: false });
  stage.add(layer);

  const getRevealedCells = createRevealedCellsCache();
  // Vision paints first: it erases its lit regions with destination-out,
  // and drawing fog afterwards keeps that eraser off the fog of war.
  const visionShape = new Konva.Shape({
    name: 'vision',
    listening: false,
    sceneFunc: (context) => paintVision(context._context, mr),
  });
  layer.add(visionShape);

  const fogShape = new Konva.Shape({
    name: 'fog',
    listening: false,
    sceneFunc: (context) => paintFog(context._context, mr, getRevealedCells),
  });
  layer.add(fogShape);

  function sync() {
    const activeId = activeMapIdSignal.value;
    const map = mr.state?.map || (activeId ? mapsSignal.value?.get(activeId) : null);
    if (map && typeof map.width_cells === 'number' && typeof map.height_cells === 'number'
        && typeof map.cell_px === 'number') {
      const w = map.width_cells * map.cell_px;
      const h = map.height_cells * map.cell_px;
      layer.clipFunc((ctx) => { ctx.rect(0, 0, w, h); });
    } else {
      layer.clipFunc(null);
    }
    const fog = mr.state?.fog ?? { mode: FOG_MODES.HIDDEN, revealed: [] };
    layer.visible(fog.mode === FOG_MODES.HIDDEN);
    layer.batchDraw();
  }

  sync();

  // React to any signal that influences fog / vision output.
  const dispose = effect(() => {
    fogSignal.value;
    tokensSignal.value;
    wallsSignal.value;
    lightsSignal.value;
    settingsSignal.value;
    activeMapIdSignal.value;
    mapsSignal.value;
    tablePhaseSignal.value; // alpha changes with phase - repaint
    sync();
  });

  return { layer, dispose, sync };
}

export function paintFog(ctx, mr, getCells = parseRevealedCells) {
  const map = mr.state?.map;
  if (!map) return;
  const fog = mr.state?.fog ?? { mode: FOG_MODES.HIDDEN, revealed: [] };
  if (fog.mode !== FOG_MODES.HIDDEN) return;

  const { width_cells: wc, height_cells: hc, cell_px: px } = map;
  ctx.beginPath();
  ctx.rect(0, 0, wc * px, hc * px);
  for (const [c, r] of getCells(fog.revealed)) {
    ctx.rect(c * px, r * px, px, px);
  }
  // Narrative mode drops GM fog alpha from 0.45 → 0.30 so the overlay
  // reads as "atmospheric" rather than "oppressive" on dark maps when
  // the table is in conversation. Player fog stays fully opaque - it's
  // a hide-vs-reveal contract, not a stylistic dial.
  const gmAlpha = tablePhaseSignal.value === UI_MODES.NARRATIVE ? 0.3 : 0.45;
  ctx.fillStyle = drawsGmView(mr) ? `rgba(0, 0, 0, ${gmAlpha})` : 'rgba(0, 0, 0, 1)';
  ctx.fill('evenodd');
}

export function paintVision(ctx, mr) {
  const map = mr.state?.map;
  if (!map) return;
  if (drawsGmView(mr)) return;

  const mapId = mr.state.activeMapId;
  const tokenOrigins = collectVisionOrigins(mr, mapId);
  const lightOrigins = lightsAsVisionOrigins(onMap(mr.state?.lights, mapId));
  const origins = [...tokenOrigins, ...lightOrigins];
  if (origins.length === 0) return;

  const walls = collectBlockingWalls(mr, mapId);
  const { width_cells: wc, height_cells: hc, cell_px: px } = map;
  const w = wc * px;
  const h = hc * px;

  ctx.fillStyle = DARKNESS_FILL;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const o of origins) {
    paintSeenRegion(ctx, o, Math.max(o.bright, o.dark), 0, walls, w, h);
  }
  ctx.restore();

  const darkvision = origins.filter((o) => o.dark > o.bright);
  if (darkvision.length === 0) return;
  ctx.fillStyle = DARKVISION_TINT;
  for (const o of darkvision) paintSeenRegion(ctx, o, o.dark, o.bright, walls, w, h);
}

// Fill the ring between `inner` and `outer` that the origin can see.
// Each wall shadow is its own clip, and clips intersect, so overlapping
// shadows and overlapping origins never cancel each other out.
function paintSeenRegion(ctx, o, outer, inner, walls, w, h) {
  if (outer <= 0) return;
  const extend = Math.max(w, h) + SHADOW_EXTEND;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(o.x + outer, o.y);
  ctx.arc(o.x, o.y, outer, 0, Math.PI * 2);
  ctx.clip();
  if (inner > 0) {
    clipOutside(ctx, w, h, () => {
      ctx.moveTo(o.x + inner, o.y);
      ctx.arc(o.x, o.y, inner, 0, Math.PI * 2);
    });
  }
  for (const wall of walls) {
    clipOutside(ctx, w, h, () => drawShadowQuad(ctx, o.x, o.y, wall.p1, wall.p2, extend));
  }
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.fill();
  ctx.restore();
}

function clipOutside(ctx, w, h, drawShape) {
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  drawShape();
  ctx.clip('evenodd');
}

function onMap(collection, mapId) {
  if (!collection) return [];
  return [...collection.values()].filter((item) => item?.map_id === mapId);
}

function collectVisionOrigins(mr, mapId) {
  const out = [];
  const cellPx = mr.state?.map?.cell_px ?? 40;
  const myId = mr.state?.widgetManager?.userId ?? null;
  const unitsPerCell = mr.state?.settings?.systemConfig?.movement?.unitsPerCell || 5;
  for (const t of onMap(mr.state.tokens, mapId)) {
    const bright = typeof t.vision_radius === 'number' ? t.vision_radius : 0;
    const dark = typeof t.darkvision_radius === 'number' ? t.darkvision_radius : 0;
    if (bright <= 0 && dark <= 0) continue;
    if (t.owner_id && t.owner_id !== myId) continue;
    const tx = t.x !== undefined ? t.x : (t.col + (t.size || 1) / 2) * cellPx;
    const ty = t.y !== undefined ? t.y : (t.row + (t.size || 1) / 2) * cellPx;
    out.push({
      x: tx, y: ty,
      bright: (bright / unitsPerCell) * cellPx,
      dark: (dark / unitsPerCell) * cellPx,
    });
  }
  return out;
}

function collectBlockingWalls(mr, mapId) {
  const out = [];
  for (const w of onMap(mr.state?.walls, mapId)) {
    if (w?.blocks_sight === false) continue;
    if (!w?.p1 || !w?.p2) continue;
    out.push(w);
  }
  return out;
}

function drawShadowQuad(ctx, ox, oy, p1, p2, extend) {
  const d1x = p1.x - ox, d1y = p1.y - oy;
  const d2x = p2.x - ox, d2y = p2.y - oy;
  const len1 = Math.hypot(d1x, d1y) || 1;
  const len2 = Math.hypot(d2x, d2y) || 1;
  const f1x = p1.x + (d1x / len1) * extend;
  const f1y = p1.y + (d1y / len1) * extend;
  const f2x = p2.x + (d2x / len2) * extend;
  const f2y = p2.y + (d2y / len2) * extend;
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(f1x, f1y);
  ctx.lineTo(f2x, f2y);
  ctx.lineTo(p2.x, p2.y);
  ctx.closePath();
}
