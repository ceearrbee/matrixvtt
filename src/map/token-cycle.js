/**
 * Keyboard token selection. Pure cycle order plus the screen-reader
 * description, kept out of the key-binding hook so both are testable
 * without a stage.
 */

import { DISPOSITIONS } from '../utils/constants.js';
import { isTokenHpVisible } from '../utils/token-visibility.js';
import { heightWords } from '../utils/token-height.js';
import { harmSummary } from '../ui/harm-summary.js';
import { cellToPixel, gridTypeOf } from '../utils/grid-coords.js';
import { measureDistanceCells } from '../utils/hexGrid.js';

export function cycleTokenId({ tokens, activeMapId, currentId, dir = 1, isVisible = null }) {
  const onMap = [...(tokens?.values?.() ?? [])]
    .filter((t) => t.map_id === activeMapId)
    .filter((t) => (isVisible ? isVisible(t) : true))
    .sort((a, b) => (a.row - b.row) || (a.col - b.col) || String(a.id).localeCompare(String(b.id)));
  if (onMap.length === 0) return null;
  const idx = onMap.findIndex((t) => t.id === currentId);
  if (idx === -1) return dir > 0 ? onMap[0].id : onMap[onMap.length - 1].id;
  return onMap[(idx + dir + onMap.length) % onMap.length].id;
}

const SIDES = { [DISPOSITIONS.HOSTILE]: 'foe', [DISPOSITIONS.FRIENDLY]: 'friend' };

/** Where a token stands, counted from 1. */
export const tokenPlace = (token) => `column ${(token.col ?? 0) + 1}, row ${(token.row ?? 0) + 1}`;

/** Cells from the viewer's nearest own token on the same map, or null for the GM and without one. */
function cellsFromMe(state, token) {
  const me = state.widgetManager?.userId;
  if (!me || state.isGM() || token.owner_user_id === me) return null;
  const gridType = gridTypeOf(state);
  const at = (t) => cellToPixel(state.map, t.col, t.row, gridType);
  const cells = [...(state.tokens?.values() ?? [])]
    .filter((t) => t.owner_user_id === me && t.map_id === token.map_id)
    .map((t) => Math.round(measureDistanceCells(at(t), at(token), { gridType, cellPx: state.map?.cell_px || 40 })));
  return cells.length > 0 ? Math.min(...cells) : null;
}

/** The place of a token and how far it is from the viewer's own. */
export function tokenWhere(state, token) {
  const cells = cellsFromMe(state, token);
  return cells === null ? tokenPlace(token) : `${tokenPlace(token)}, ${cells} ${cells === 1 ? 'cell' : 'cells'} from you`;
}

function harmText(state, token) {
  if (!isTokenHpVisible(state, token)) return null;
  if (token.hp_max > 0) return `${token.hp_current ?? 0} of ${token.hp_max} HP`;
  return harmSummary(state.settings?.systemConfig, token);
}

/** A token in words: its side, its place, and its harm where this viewer may see it. */
export function describeToken(state, token) {
  const facts = [token.name || 'Token', SIDES[token.disposition], tokenWhere(state, token), heightWords(token), harmText(state, token)];
  const move = state.canMoveToken?.(token.id) ? ' Arrow keys move it.' : '';
  return `${facts.filter(Boolean).join(', ')}.${move}`;
}
