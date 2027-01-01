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
import { tokenCentre, tokenRadius } from './token-group.js';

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
      paintDragGhost(ctx, mr);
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

/** While a token is dragged: a dashed ring where it stood, and a ring where it will land. */
export function paintDragGhost(ctx, mr) {
  const origin = mr._dragOrigin;
  const map = mr.state?.map;
  if (!mr._colors?.tokenRim || !mr.draggedToken || !origin || !map) return;
  const zoom = mr.zoom || 1;
  const gridType = gridTypeOf(mr.state);
  ctx.save();
  ctx.strokeStyle = mr._colors.selected;
  ctx.lineWidth = 1.5 / zoom;
  for (const id of [mr.draggedToken, ...origin.carried]) {
    const token = mr.state.tokens.get(id);
    if (!token) continue;
    const start = id === mr.draggedToken ? origin : token;
    const from = tokenCentre({ ...token, col: start.col, row: start.row }, map, gridType);
    const radius = tokenRadius(from.size, from.cellPx);
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(from.x, from.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    const end = mr._dragPreview?.get(id);
    if (!end || (end.col === start.col && end.row === start.row)) continue;
    const to = tokenCentre({ ...token, ...end }, map, gridType);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(to.x, to.y, radius + 2 / zoom, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function paintMeasure(ctx, mr) {
  if (mr._measureStart && mr._measureEnd) paintMeasureLine(ctx, mr, mr._measureStart, mr._measureEnd, mr._measureCorners);
  for (const { start, end, corners } of mr._remoteMeasures.values()) paintMeasureLine(ctx, mr, start, end, corners);
}

/** One leg between every two places, and the length of them all on the last one. */
export function paintMeasureLine(ctx, mr, start, end, corners = []) {
  const map = mr.state?.map;
  const cellPx = map?.cell_px || 40;
  const gridType = gridTypeOf(mr.state);
  const starts = [start, ...corners];
  const legs = starts.map((from, i) => ({ from, to: starts[i + 1] ?? end }));
  const cells = legs.reduce((sum, { from, to }) => sum + measureDistanceCells(from, to, { gridType, cellPx }), 0);
  const label = `${Math.round(cells * (map?.cell_feet || CELL_FEET))} ft`;
  const { from, to } = legs[legs.length - 1];
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  if (mr._colors?.rulerBg) {
    for (const leg of legs) paintRulerLeg(ctx, mr.zoom || 1, leg, cellPx);
    paintRulerLabel(ctx, mr, middle, label);
  } else {
    for (const leg of legs) paintPlainLeg(ctx, leg);
    paintPlainLabel(ctx, middle, label);
  }
}

function paintPlainLeg(ctx, { from, to }) {
  ctx.strokeStyle = MAP_COLORS.MEASURE_LINE;
  ctx.setLineDash([6, 3]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function paintPlainLabel(ctx, { x, y }, label) {
  ctx.fillStyle = 'white';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 5);
}

/** A line with a tick at every cell. Sizes are screen pixels. */
function paintRulerLeg(ctx, zoom, { from, to }, cellPx) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const crossMark = (at, halfWidth) => {
    const x = from.x + (dx * at) / length;
    const y = from.y + (dy * at) / length;
    const nx = (-dy / length) * (halfWidth / zoom);
    const ny = (dx / length) * (halfWidth / zoom);
    ctx.moveTo(x - nx, y - ny);
    ctx.lineTo(x + nx, y + ny);
  };

  ctx.save();
  ctx.strokeStyle = MAP_COLORS.MEASURE_LINE;
  ctx.lineWidth = 2 / zoom;
  ctx.setLineDash([6 / zoom, 3 / zoom]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  if (length > 0) {
    ctx.beginPath();
    crossMark(0, 6);
    for (let at = cellPx; at < length; at += cellPx) crossMark(at, 4);
    crossMark(length, 6);
    ctx.stroke();
  }
  ctx.restore();
}

/** The distance on a small plate. Sizes are screen pixels. */
function paintRulerLabel(ctx, mr, { x, y: middleY }, label) {
  const { rulerBg, rulerBorder, rulerText, labelFont } = mr._colors;
  const zoom = mr.zoom || 1;
  const fontSize = 12 / zoom;
  ctx.save();
  ctx.font = `600 ${fontSize}px ${labelFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const y = middleY - 14 / zoom;
  const width = ctx.measureText(label).width + 12 / zoom;
  const height = fontSize + 6 / zoom;
  ctx.fillStyle = rulerBg;
  ctx.strokeStyle = rulerBorder;
  ctx.lineWidth = 1 / zoom;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, 4 / zoom);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rulerText;
  ctx.fillText(label, x, y);
  ctx.restore();
}
