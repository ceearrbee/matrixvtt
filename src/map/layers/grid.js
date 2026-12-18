/**
 * Konva grid layer.
 *
 * Single Konva.Shape whose sceneFunc draws either a square or hex
 * grid via the underlying Canvas2D context. Dependencies:
 * `mapsSignal`, `activeMapIdSignal`, `settingsSignal`,
 * `gridCalibrationSignal` - a change to any of those rebuilds the path. Zoom-dependent stroke width is
 * applied inside the sceneFunc, so per-frame resync from
 * `MapRenderer.render()` is enough.
 */
import { effect } from '@preact/signals';
import Konva from 'konva';
import { activeMapIdSignal, mapsSignal, settingsSignal } from '../../state/signals.js';
import { gridCalibrationSignal } from '../../state/ui-signals.js';
import { gridTypeOf } from '../../utils/grid-coords.js';
import { boxToGrid } from '../grid-calibration.js';
import { MARQUEE_MODES, TOKEN_COLORS } from '../../utils/ui-constants.js';

const SQRT3 = Math.sqrt(3);

/**
 * Fallback halo when a theme has not published one. Dark, because the
 * themes that omit it are the dark ones, whose grid line is light.
 */
const DEFAULT_GRID_HALO = 'rgba(0, 0, 0, 0.28)';
const HALO_WIDTH_PX = 2.5;
const EDGE_SHADOW_PX = [1, 2, 4, 6, 8];

export function createGridLayer(stage, mr) {
  const layer = new Konva.Layer({ listening: false });
  stage.add(layer);

  const shape = new Konva.Shape({
    listening: false,
    sceneFunc: (context) => paintGrid(context._context, mr),
  });
  layer.add(shape);
  layer.add(new Konva.Shape({
    listening: false,
    sceneFunc: (context) => paintMapEdge(context._context, mr),
  }));

  function sync() { layer.batchDraw(); }

  const dispose = effect(() => {
    activeMapIdSignal.value;
    mapsSignal.value;
    settingsSignal.value;
    gridCalibrationSignal.value;
    sync();
  });

  return { layer, dispose, sync };
}

/**
 * The shadow a map lying on a table throws to its right and below. Flat
 * strips, because a blurred shadow would be computed again on every pan.
 */
export function paintMapEdge(ctx, mr) {
  const map = mr.state?.map;
  const color = mr._colors?.edgeShadow;
  if (!map || !color) return;
  const zoom = mr.zoom || 1;
  const w = map.width_cells * map.cell_px;
  const h = map.height_cells * map.cell_px;
  ctx.fillStyle = color;
  for (const px of EDGE_SHADOW_PX) {
    const reach = px / zoom;
    ctx.fillRect(w, reach, reach, h);
    ctx.fillRect(reach, h, w - reach, reach);
  }
}

/**
 * The grid line token is tuned to the app theme, which knows nothing
 * about the image or tile the GM put underneath it: a pale tile under a
 * dark theme left the grid invisible. So every line is drawn twice, a
 * wider halo of the opposite polarity first and the themed line on top.
 * Against a background that matches the theme the halo disappears and
 * nothing looks different; against the opposite one the halo is what
 * you read. Costs one extra stroke of an already-built path.
 */
export function paintGrid(ctx, mr) {
  const map = mr.state?.map;
  if (!map) return;
  const zoom = mr.zoom || 1;

  const gridType = gridTypeOf(mr.state);
  if (gridType === 'hex_pointy' || gridType === 'hex_flat') buildHexGrid(ctx, map, gridType);
  else buildSquareGrid(ctx, map);

  ctx.strokeStyle = mr._colors?.gridHalo || DEFAULT_GRID_HALO;
  ctx.lineWidth = HALO_WIDTH_PX / zoom;
  ctx.stroke();

  ctx.strokeStyle = mr._colors?.gridLine || 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1 / zoom;
  ctx.stroke();

  paintCalibrationPreview(ctx, mr, map);
}

// The box being dragged, else the last one recorded.
function calibrationBox(mr) {
  if (mr.areaSelectionMode === MARQUEE_MODES.CALIBRATE && mr.areaSelectionStart && mr.areaSelectionCurrent) {
    return {
      x1: mr.areaSelectionStart.x, y1: mr.areaSelectionStart.y,
      x2: mr.areaSelectionCurrent.x, y2: mr.areaSelectionCurrent.y,
    };
  }
  const recorded = gridCalibrationSignal.value;
  return recorded?.mapId === activeMapIdSignal.value ? recorded.box : null;
}

// The grid the box would make, drawn over the map as it is now.
function paintCalibrationPreview(ctx, mr, map) {
  const box = calibrationBox(mr);
  if (!box) return;
  const { cellPx, offsetX, offsetY } = boxToGrid(box);
  const width = map.width_cells * map.cell_px;
  const height = map.height_cells * map.cell_px;
  ctx.strokeStyle = TOKEN_COLORS.AREA_SELECT;
  ctx.lineWidth = 1.5 / (mr.zoom || 1);
  ctx.beginPath();
  for (let x = offsetX; x <= width; x += cellPx) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = offsetY; y <= height; y += cellPx) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
}

function buildSquareGrid(ctx, map) {
  ctx.beginPath();
  for (let c = 0; c <= map.width_cells; c++) {
    ctx.moveTo(c * map.cell_px, 0);
    ctx.lineTo(c * map.cell_px, map.height_cells * map.cell_px);
  }
  for (let r = 0; r <= map.height_cells; r++) {
    ctx.moveTo(0, r * map.cell_px);
    ctx.lineTo(map.width_cells * map.cell_px, r * map.cell_px);
  }
}

function buildHexGrid(ctx, map, orientation) {
  const size = map.cell_px;
  const w = map.width_cells * size;
  const hMap = map.height_cells * size;
  ctx.beginPath();
  if (orientation === 'hex_pointy') {
    const dx = SQRT3 * size;
    const dy = 1.5 * size;
    const cols = Math.ceil(w / dx) + 1;
    const rows = Math.ceil(hMap / dy) + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = c * dx + (r % 2 === 1 ? dx / 2 : 0);
        const cy = r * dy + size;
        hexPath(ctx, cx, cy, size, Math.PI / 6);
      }
    }
  } else {
    const dx = 1.5 * size;
    const dy = SQRT3 * size;
    const cols = Math.ceil(w / dx) + 1;
    const rows = Math.ceil(hMap / dy) + 1;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const cx = c * dx + size;
        const cy = r * dy + (c % 2 === 1 ? dy / 2 : 0);
        hexPath(ctx, cx, cy, size, 0);
      }
    }
  }
}

function hexPath(ctx, cx, cy, size, rot) {
  for (let i = 0; i < 6; i++) {
    const a = rot + (Math.PI / 3) * i;
    const x = cx + size * Math.cos(a);
    const y = cy + size * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
