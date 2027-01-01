import { allocateEntityId } from '../../utils/stable-id.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { sidePins } from '../../map/connected-maps.js';
import { requireGM } from './require-gm.js';

/**
 * Links two maps with a pin on `side` of the first and one on the opposite
 * side of the other. Each leads to the other, and only a GM sees them.
 * `shown` holds what players see of the link: `shows_map` and `shows_trail`.
 */
export async function connectMaps(sm, mapId, otherId, side, shown = {}) {
  requireGM(sm, 'connect maps');
  const map = sm.maps.get(mapId);
  const other = sm.maps.get(otherId);
  if (!map || !other || mapId === otherId) throw new VTTError(ErrorType.VALIDATION, 'Pick another map to connect.');
  const outId = await allocateEntityId('pin', sm.pins);
  const backId = await allocateEntityId('pin', new Map([...sm.pins, [outId, null]]));
  const [out, back] = sidePins(map, other, side);
  const name = (m) => m.name || 'Untitled map';
  sm.yjs.doc.transact(() => {
    sm.yjs.pinsMap.set(outId, { id: outId, map_id: mapId, ...out, label: `To ${name(other)}`, gm_only: true, target_pin_id: backId, ...shown });
    sm.yjs.pinsMap.set(backId, { id: backId, map_id: otherId, ...back, label: `To ${name(map)}`, gm_only: true, target_pin_id: outId, ...shown });
  });
}
