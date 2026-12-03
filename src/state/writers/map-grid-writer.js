/**
 * Applying a grid calibration: the map and everything placed on it move
 * together, in one transaction so peers never see a new grid under old
 * positions. The origin keeps it out of the undo history (see
 * YjsManager's trackedOrigins): undoing an entity move after the grid
 * has changed would put it back on a grid that is gone.
 */

import { isGM } from '../reader.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { readFog, writeFog } from '../fog-store.js';
import {
  makeRemap, remapWall, remapLight, remapDrawing, remapToken, remapPin, remapTemplate,
} from '../../map/grid-remap.js';

const CALIBRATE_ORIGIN = 'map-calibrate';

function remapCollection(ymap, mapId, remapOne) {
  for (const [id, value] of [...ymap.entries()]) {
    if (value?.map_id === mapId) ymap.set(id, remapOne(value));
  }
}

export async function calibrateMapGrid(sm, mapId, patch) {
  if (!isGM(sm)) throw new VTTError(ErrorType.PERMISSION, 'Only the GM can calibrate the grid.');
  const map = sm.maps.get(mapId);
  if (!map) return;
  const m = makeRemap(map, patch);
  const y = sm.yjs;
  y.doc.transact(() => {
    y.mapsMap.set(mapId, { ...map, ...patch });
    remapCollection(y.wallsMap, mapId, (w) => remapWall(w, m));
    remapCollection(y.lightsMap, mapId, (l) => remapLight(l, m));
    remapCollection(y.pinsMap, mapId, (p) => remapPin(p, m));
    remapCollection(y.tokensMap, mapId, (t) => remapToken(t, m));
    remapCollection(y.templatesMap, mapId, (t) => remapTemplate(t, m));
    const strokes = y.drawingsArray.toArray();
    for (let i = strokes.length - 1; i >= 0; i--) {
      if (strokes[i]?.map_id !== mapId) continue;
      y.drawingsArray.delete(i, 1);
      y.drawingsArray.insert(i, [remapDrawing(strokes[i], m)]);
    }
    const fog = readFog(y).get(mapId);
    if (fog?.revealed.length) writeFog(y, mapId, { ...fog, revealed: m.fogCells(fog.revealed) });
  }, CALIBRATE_ORIGIN);
}
