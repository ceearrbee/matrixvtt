/**
 * A GM acts as a character or NPC: its token is selected,
 * its sheet opens and chat speaks as it until the GM stops. Only this
 * GM's view changes; nothing is written to the room.
 */

import { activeMapIdSignal } from '../state/signals.js';
import { speakAsSignal } from '../state/ui-signals.js';

export function actAs(ui, tokenId) {
  if (!ui.state.isGM()) return;
  const token = ui.state.tokens.get(tokenId);
  if (!token) return;
  if (token.map_id === activeMapIdSignal.value) {
    ui.mapRenderer?.setSelectedToken?.(tokenId);
    ui.mapRenderer?.panToToken?.(tokenId);
  }
  if (typeof ui.previewToken === 'function') ui.previewToken(tokenId);
  else ui._selectTokenAndSwitchTab?.(tokenId);
  ui.setSpeakAs(tokenId);
}

export function stopActingAs(ui) {
  ui.setSpeakAs('');
}

export function isActingAs(tokenId) {
  return !!tokenId && speakAsSignal.value === tokenId;
}

/** The sheet's token, preferring one on the map that is open. */
export function tokenForSheet(state, sheetId) {
  let fallback = null;
  for (const token of state.tokens.values()) {
    if (token.sheet_id !== sheetId) continue;
    if (token.map_id === activeMapIdSignal.value) return token;
    fallback ??= token;
  }
  return fallback;
}
