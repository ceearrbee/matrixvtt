/**
 * Two taps in place of a drag. A press that ends where it began waits, and
 * the next press ends the shape. `second` on the one-shot signal says so,
 * which gives the banner, Cancel and Escape for free.
 */
import { pendingPlacementSignal } from '../../state/signals.js';
import { oneShotMapModeSignal } from '../../state/ui-signals.js';
import { isFogBrushTool } from '../actions/fog-brush.js';

const TAP_PX = 4;

export const isTap = (mr, a, b) => Math.hypot(b.x - a.x, b.y - a.y) * mr.zoom < TAP_PX;

export const awaitsSecondTap = () => oneShotMapModeSignal.value?.second === true;

export function forgetFirstTap() {
  if (!awaitsSecondTap()) return;
  const { second: _second, ...mode } = oneShotMapModeSignal.value;
  oneShotMapModeSignal.value = mode.kind === 'stroke' ? null : mode;
}

// The pointer's own marquee is not armed, so a click there stays a click.
function mayWait(mr) {
  if (mr.areaSelectionMode) return oneShotMapModeSignal.value?.kind === 'area';
  const freehand = mr.activeTool === 'pencil' || isFogBrushTool(mr.activeTool);
  return !freehand && !oneShotMapModeSignal.value && !pendingPlacementSignal.value;
}

/** Call when a press ends. True: it was the first tap, so the shape stays open. */
export function takeFirstTap(mr, moved) {
  if (moved || awaitsSecondTap() || !mayWait(mr)) {
    forgetFirstTap();
    return false;
  }
  oneShotMapModeSignal.value = { ...(oneShotMapModeSignal.value ?? { kind: 'stroke' }), second: true };
  mr._suppressNextClick = true;
  mr.render?.();
  return true;
}
