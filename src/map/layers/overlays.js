/**
 * Konva transient overlay layer.
 *
 * Covers the short-lived UI that
 * doesn't fit anywhere else: AoE preview rings, area-selection
 * marquee, measure tool, and map pins.
 *
 * Each of these is driven by mutable class state on `mr`
 * (`mr.drawing`, `mr.areaSelection*`, `mr._measureStart/End`,
 * `mr.state.pins`) rather than a signal, so the layer doesn't
 * subscribe - instead MapRenderer's `render()` calls `sync()` every
 * frame. The drawing code uses a single Konva.Shape + sceneFunc so we
 * keep the legacy Canvas2D helpers unchanged.
 */

import Konva from 'konva';
import { getTokensInCircle, getTokensInCone } from '../../utils/geometry.js';
import { marqueeColors } from '../token-marquee.js';
import { measureDistanceCells } from '../../utils/hexGrid.js';
import { activeMapIdSignal, mapsSignal } from '../../state/signals.js';
import { MAP_COLORS, MARQUEE_MODES } from '../../utils/ui-constants.js';
import { gridTypeOf } from '../../utils/grid-coords.js';

const CELL_FEET = 5;

export function createOverlaysLayer(stage, mr) {
  const layer = new Konva.Layer({ listening: false });
  stage.add(layer);

  const shape = new Konva.Shape({
    listening: false,
    sceneFunc: (context) => {
      const ctx = context._context;
      paintAoEHighlight(ctx, mr);
      paintAreaSelection(ctx, mr);
      paintFogBrush(ctx, mr);
      paintMeasure(ctx, mr);
    },
  });
  layer.add(shape);
  // One ring for the current combatant. Its pulse redraws this light layer, not the tokens layer.
  const turnRing = new Konva.Circle({ visible: false, listening: false });
  layer.add(turnRing);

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
    layer.batchDraw();
  }

  return { layer, sync, turnRing };
}

export function paintAoEHighlight(ctx, mr) {
  const { isActive, start, current } = mr.drawing || {};
  if (!isActive || !start || !current) return;
  if (mr.activeTool !== 'circle' && mr.activeTool !== 'template-cone') return;

  const cellPx = mr.state?.map?.cell_px ?? 40;
  const { x: sx, y: sy } = start;
  const { x: ex, y: ey } = current;
  const dx = ex - sx;
  const dy = ey - sy;
  const distFeet = (Math.sqrt(dx * dx + dy * dy) / cellPx) * CELL_FEET;

  const gridType = gridTypeOf(mr.state);
  const activeId = activeMapIdSignal.value;
  const activeTokens = new Map(
    [...mr.state.tokens].filter(([, t]) => t?.map_id === activeId),
  );
  const hitIds = mr.activeTool === 'circle'
    ? getTokensInCircle(activeTokens, { x: sx, y: sy }, distFeet, cellPx, CELL_FEET, { gridType })
    : getTokensInCone(activeTokens, { x: sx, y: sy }, Math.atan2(dy, dx), distFeet, 90, cellPx, CELL_FEET, { gridType });

  if (!hitIds.length) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 80, 80, 0.85)';
  ctx.lineWidth = 2.5 / (mr.zoom || 1);
  for (const id of hitIds) {
    const t = mr.state.tokens.get(id);
    if (!t) continue;
    const tx = t.x !== undefined ? t.x : (t.col + (t.size || 1) / 2) * cellPx;
    const ty = t.y !== undefined ? t.y : (t.row + (t.size || 1) / 2) * cellPx;
    const r = ((t.size || 1) * cellPx) / 2 + 4;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function paintAreaSelection(ctx, mr) {
  if (!mr.areaSelectionMode || !mr.areaSelectionStart || !mr.areaSelectionCurrent) return;
  const x = Math.min(mr.areaSelectionStart.x, mr.areaSelectionCurrent.x);
  const y = Math.min(mr.areaSelectionStart.y, mr.areaSelectionCurrent.y);
  const w = Math.abs(mr.areaSelectionCurrent.x - mr.areaSelectionStart.x);
  const h = Math.abs(mr.areaSelectionCurrent.y - mr.areaSelectionStart.y);
  const { fill, stroke } = marqueeColors(mr.areaSelectionMode);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
}

// The squares a brush stroke has covered so far, tinted like the
// rectangle: one path, one fill, one stroke, however long the stroke.
export function paintFogBrush(ctx, mr) {
  const stroke = mr._fogBrush;
  const map = mr.state?.map;
  if (!stroke || !map) return;
  const { fill, stroke: line } = marqueeColors(stroke.reveal ? MARQUEE_MODES.REVEAL : MARQUEE_MODES.HIDE);
  const px = map.cell_px;
  const { squares } = stroke;
  ctx.beginPath();
  for (let i = 0; i < squares.length; i += 2) ctx.rect(squares[i] * px, squares[i + 1] * px, px, px);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1 / (mr.zoom || 1);
  ctx.stroke();
}

function paintMeasure(ctx, mr) {
  if (mr._measureStart && mr._measureEnd) paintMeasureLine(ctx, mr, mr._measureStart, mr._measureEnd);
  for (const { start, end } of mr._remoteMeasures.values()) paintMeasureLine(ctx, mr, start, end);
}

function paintMeasureLine(ctx, mr, start, end) {
  const { x: x1, y: y1 } = start;
  const { x: x2, y: y2 } = end;
  ctx.strokeStyle = MAP_COLORS.MEASURE_LINE;
  ctx.setLineDash([6, 3]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  const cellPx = mr.state?.map?.cell_px || 40;
  const cellFeet = mr.state?.map?.cell_feet || CELL_FEET;
  const gridType = gridTypeOf(mr.state);
  const cells = measureDistanceCells({ x: x1, y: y1 }, { x: x2, y: y2 }, { gridType, cellPx });
  const feet = Math.round(cells * cellFeet);
  ctx.fillStyle = 'white';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${feet} ft`, (x1 + x2) / 2, (y1 + y2) / 2 - 5);
}
