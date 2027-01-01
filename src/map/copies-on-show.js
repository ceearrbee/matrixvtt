import { activeMapIdSignal, fogSignal, mapsSignal, pinsSignal } from '../state/signals.js';
import { FOG_MODES } from '../utils/ui-constants.js';
import { connectedMaps } from './connected-maps.js';
import { drawsGmView } from './view-as-player.js';

const GAP_ON_TABLE = 1.5;
const GAP_IN_CLASSIC = 1;
const NOTHING_REVEALED = Object.freeze([]);

/** The connected maps this viewer sees beside the active one: a GM all of them, a player the shown ones. */
export function copiesOnShow(mr, mapId = activeMapIdSignal.value) {
  const gap = mr._colors?.mapSheet ? GAP_ON_TABLE : GAP_IN_CLASSIC;
  return connectedMaps(pinsSignal.value, mapsSignal.value, mapId, gap, { gm: drawsGmView(mr) });
}

/** The revealed squares of a map that lies in fog for this viewer, or null where no fog hides anything. */
export function revealedInFog(mr, mapId) {
  const fog = fogSignal.value.get(mapId);
  if (drawsGmView(mr) || (fog && fog.mode !== FOG_MODES.HIDDEN)) return null;
  return fog?.revealed ?? NOTHING_REVEALED;
}
