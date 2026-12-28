/** Reads out the token moves of other people, once a token rests. The own moves are read out where they are made. */
import { announceOnMap } from '../../map/input/keyboard.js';
import { tokenWhere } from '../../map/token-cycle.js';

const REST_MS = 1000;

/** @returns {() => void} stops listening */
export function watchMoves(ui) {
  const { state } = ui;
  const tokensMap = state.yjs?.tokensMap;
  if (!tokensMap) return () => {};
  const before = new Map();
  let timer = null;

  const tell = () => {
    const lines = [];
    for (const [id, from] of before) {
      const token = state.tokens.get(id);
      const moved = token && (token.col !== from.col || token.row !== from.row);
      if (!moved || token.map_id !== state.map?.id || !state.isTokenVisibleToPlayer(token)) continue;
      lines.push(`${token.name || 'A token'} moves to ${tokenWhere(state, token)}.`);
    }
    before.clear();
    if (lines.length > 0) announceOnMap(lines.join(' '));
  };

  const onChange = (event) => {
    if (event.transaction.origin !== 'remote' || !state.loaded || state.refreshing) return;
    event.changes.keys.forEach(({ action, oldValue }, id) => {
      const now = tokensMap.get(id);
      if (action !== 'update' || !oldValue || (now.col === oldValue.col && now.row === oldValue.row)) return;
      if (!before.has(id)) before.set(id, oldValue);
      clearTimeout(timer);
      timer = setTimeout(tell, REST_MS);
    });
  };

  tokensMap.observe(onChange);
  return () => { clearTimeout(timer); tokensMap.unobserve(onChange); };
}
