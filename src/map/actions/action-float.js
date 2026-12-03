/**
 * Plays the map float for one live vtt_action on this client. The viewer's
 * own rules decide what shows: hidden tokens show nothing to players, and
 * HP-private tokens show "hit" instead of the number.
 */

import { actionFloatFor } from '../layers/action-floats.js';
import { tokenCentre, getTokenRadius } from '../token-geometry.js';
import { isTokenHpVisible } from '../../utils/token-visibility.js';
import { gridTypeOf } from '../../utils/grid-coords.js';

function isShownToViewer(state, token) {
  if (state.isGM?.()) return true;
  if (token.layer === 'gm') return false;
  return state.isTokenVisibleToPlayer?.(token) !== false;
}

/**
 * @param {any} mr  the MapRenderer
 * @param {any} action  validated vtt_action payload
 */
export function playActionFloat(mr, action) {
  const api = mr._actionFloatsApi;
  const state = mr.state;
  const map = state?.map;
  if (!api || !map) return;

  const token = state.tokens?.get?.(action?.target_token_id);
  if (!token || token.map_id !== map.id || !isShownToViewer(state, token)) return;

  const float = actionFloatFor(action, { showNumber: isTokenHpVisible(state, token) });
  const centre = tokenCentre(map, token, gridTypeOf(state));
  if (!float || !centre) return;

  api.addFloat(centre.x, centre.y - getTokenRadius(token, map.cell_px || 40), float.text, float.colorKey);
}
