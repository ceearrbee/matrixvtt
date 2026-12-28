/** What the map shows by itself: all of it, or the place around one token. */
import { activeMapIdSignal } from '../state/signals.js';
import { panToToken } from './layers/tokens.js';
import { ZOOM_MAX } from './input/pan-zoom.js';
import { fitToViewport } from './stage.js';

/** How much of the map lies across a phone: a move of 30 feet to either side. */
const CELLS_ACROSS = 8;

/** Goes to the token of `mr._framedToken` where it is on this map, else fits the whole map. */
export function frameView(mr) {
  fitToViewport(mr);
  const token = mr.state?.tokens?.get(mr._framedToken);
  if (!token || token.map_id !== activeMapIdSignal.value || !mr.stage) return;
  const cell = mr.state.map?.cell_px || 40;
  mr.zoom = Math.min(ZOOM_MAX, Math.max(mr.zoom, mr.stage.width() / (CELLS_ACROSS * cell)));
  panToToken(mr, mr._framedToken);
}
