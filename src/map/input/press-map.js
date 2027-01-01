/** A press on something that lies on the map: a travel pin, a door or a connected map. */
import { pendingPlacementSignal } from '../../state/signals.js';
import { isInPlayerFog } from '../../state/reader.js';
import { gridTypeOf } from '../../utils/grid-coords.js';
import { pinAt, tokenAt } from '../hit-test.js';
import { copiesOnShow } from '../copies-on-show.js';
import { copyAt } from '../connected-maps.js';
import { doorAt } from '../doors.js';
import { getTokenRadius } from '../token-geometry.js';
import { drawsGmView, pinVisible, tokenHitSkip } from '../view-as-player.js';
import { askToOpenDoor, askToTravel } from '../actions/ask-gm.js';
import { setDoorOpen } from '../actions/door-actions.js';
import { travelPinsOn } from '../actions/pin-travel.js';

/** The token under a point that this viewer can pick. */
export function tokenUnder(mr, x, y) {
  return tokenAt({
    tokens: mr.state.tokens, map: mr.state.map, gridType: gridTypeOf(mr.state), x, y,
    getRadius: getTokenRadius, skip: tokenHitSkip(mr),
  });
}

/** The travel pins of the open map that this viewer sees. */
export function travelPinsInSight(mr) {
  const { pins, activeMapId } = mr.state;
  const gm = drawsGmView(mr);
  return travelPinsOn(pins, activeMapId).filter((pin) => pinVisible(pin, gm) && (gm || !isInPlayerFog(activeMapId, pin.col, pin.row)));
}

function travelPinAt(mr, x, y) {
  const pins = new Map(travelPinsInSight(mr).map((pin) => [pin.id, pin]));
  return pinAt({ pins, x, y, cellPx: mr.state.map?.cell_px ?? 40, isGM: true, threshold: Math.max(12, 14 / (mr.zoom || 1)) });
}

/** Opens a GM's menu of the connected map at this point. False when none is there. */
export function openConnectedMapAt(mr, x, y, screenX, screenY) {
  const px = mr.state.map?.cell_px;
  const copy = mr.state.isGM?.() && px && copyAt(copiesOnShow(mr), x / px, y / px);
  if (!copy) return false;
  mr.showConnectedMapMenu?.(copy, screenX, screenY);
  return true;
}

/** With a tool or a one-time click in hand, a press is for that. */
export const handFree = (mr) => mr.activeTool === 'pointer' && !mr._pingMode && !mr._facingModeTokenId && !pendingPlacementSignal.value;

/** Whether the point answered a press. A token comes first. */
export function pressMapAt(mr, x, y, screenX, screenY) {
  if (!handFree(mr) || tokenUnder(mr, x, y)) return false;
  const gm = mr.state.isGM?.();
  const pin = travelPinAt(mr, x, y);
  if (pin) {
    if (gm) mr.showPinContextMenu?.(pin, screenX, screenY);
    else askToTravel(mr, pin.id);
    return true;
  }
  const door = doorAt(mr, x, y);
  if (door && gm) setDoorOpen(mr.state, door, !door.is_open);
  else if (door && !door.is_open) askToOpenDoor(mr, door.id);
  else return openConnectedMapAt(mr, x, y, screenX, screenY);
  return true;
}
