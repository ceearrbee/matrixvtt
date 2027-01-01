/** The measure tool: a line from one place to another, round as many corners as wanted. */
import { measuredSignal, oneShotMapModeSignal } from '../../state/ui-signals.js';
import { MAX_CORNERS, shareMeasure } from '../shared-measure.js';
import { strokeBegin } from './strokes.js';

const awaitEnd = () => { oneShotMapModeSignal.value = { kind: 'stroke', second: true }; };

export function clearMeasure(mr) {
  mr._measureStart = null;
  mr._measureEnd = null;
  mr._measureCorners = [];
  measuredSignal.value = false;
}

export function beginMeasure(mr, point) {
  clearMeasure(mr);
  mr._measureStart = point;
  mr._measureEnd = point;
  strokeBegin(point);
}

export function moveMeasure(mr, point) {
  mr._measureEnd = point;
  shareMeasure(mr, mr._measureStart, point);
}

/** The line turns here and waits for its next place. False once it has all the corners it may have. */
export function addMeasurePoint(mr, point) {
  if (mr._measureCorners.length >= MAX_CORNERS) return false;
  mr._measureCorners.push(point);
  mr._measureEnd = point;
  awaitEnd();
  shareMeasure(mr, mr._measureStart, point, { final: true });
  mr.render();
  return true;
}

/** A finished line that still lies on the map turns at its end and goes on. */
export function continueMeasure(mr) {
  if (!measuredSignal.value || !addMeasurePoint(mr, mr._measureEnd)) return false;
  measuredSignal.value = false;
  strokeBegin(mr._measureStart);
  return true;
}

/** `stays`: taps drew the line, so no drag showed it on the way. */
export function endMeasure(mr, point, stays) {
  shareMeasure(mr, mr._measureStart, point, { final: true });
  if (!stays) { clearMeasure(mr); return; }
  mr._measureEnd = point;
  measuredSignal.value = true;
}
