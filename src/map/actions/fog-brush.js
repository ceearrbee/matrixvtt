/**
 * Fog brush stroke. Cells collect while the pointer moves and the whole
 * stroke is written once, when it ends, so one drag is one fog write
 * and one undo step rather than one per pointer move.
 */

import { FOG_BRUSH_TOOLS } from '../../utils/ui-constants.js';
import { fogBrushSizeSignal } from '../../state/ui-signals.js';
import { cellsUnderBrush } from '../fog-brush.js';
import { paintFogCells } from './fog.js';
import { strokeCancel } from '../input/strokes.js';

export const isFogBrushTool = (tool) => tool === FOG_BRUSH_TOOLS.REVEAL || tool === FOG_BRUSH_TOOLS.HIDE;

export function beginFogBrush(mr, x, y) {
  if (!mr.state.isGM?.() || !mr.state.map) return;
  // `cells` dedupes and becomes the write; `squares` is [col, row, ...] as
  // numbers so painting a frame parses nothing.
  mr._fogBrush = { reveal: mr.activeTool === FOG_BRUSH_TOOLS.REVEAL, cells: new Set(), squares: [] };
  extendFogBrush(mr, x, y);
}

export function extendFogBrush(mr, x, y) {
  const stroke = mr._fogBrush;
  if (!stroke) return;
  for (const key of cellsUnderBrush({ x, y }, fogBrushSizeSignal.value, mr.state.map)) {
    if (stroke.cells.has(key)) continue;
    stroke.cells.add(key);
    const [col, row] = key.split(',');
    stroke.squares.push(Number(col), Number(row));
  }
}

export async function commitFogBrush(mr) {
  const stroke = mr._fogBrush;
  mr._fogBrush = null;
  if (stroke?.cells.size) await paintFogCells(mr, stroke.cells, stroke.reveal);
  else mr.render?.();
}

export function cancelFogBrush(mr) {
  mr._fogBrush = null;
  mr.render?.();
}

/** Abandon a stroke and the pointer stroke state behind it, writing nothing. */
export function cancelBrushStroke(mr) {
  cancelFogBrush(mr);
  strokeCancel();
}
