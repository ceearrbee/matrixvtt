/** Reads out conditions that come and go, and clocks that move, whoever changed them. */
import { conditionLabel } from '../../state/rulesets.js';

/** Changes that come together, such as Clear conditions, are read as one line. */
const REST_MS = 300;

function conditionLines(state, token, before) {
  if (token.map_id !== state.map?.id || !state.isTokenVisibleToPlayer(token)) return [];
  const had = before.conditions ?? [];
  const has = token.conditions ?? [];
  const label = (key) => conditionLabel(state.settings?.systemConfig, key);
  const parts = [
    ...has.filter((key) => !had.includes(key)).map(label),
    ...had.filter((key) => !has.includes(key)).map((key) => `no longer ${label(key)}`),
  ];
  return parts.length > 0 ? [`${token.name || 'A token'}: ${parts.join(', ')}.`] : [];
}

function clockLines(state, clock, before) {
  if (clock.filled === before.filled || (clock.gm_only && !state.isGM())) return [];
  return [`${clock.name}: ${clock.filled} of ${clock.segments}.`];
}

/** @returns {() => void} stops listening */
export function watchChanges(ui) {
  const { state } = ui;
  if (!state.yjs?.tokensMap || !state.yjs.clocksMap) return () => {};
  let lines = [];
  let timer;

  const watch = (map, linesFor) => {
    const onChange = (event) => {
      if (!state.loaded || state.refreshing) return;
      event.changes.keys.forEach(({ action, oldValue }, id) => {
        if (action === 'update' && oldValue) lines.push(...linesFor(state, map.get(id), oldValue));
      });
      if (lines.length === 0) return;
      clearTimeout(timer);
      timer = setTimeout(() => { ui._announce(lines.join(' ')); lines = []; }, REST_MS);
    };
    map.observe(onChange);
    return () => map.unobserve(onChange);
  };

  const stops = [watch(state.yjs.tokensMap, conditionLines), watch(state.yjs.clocksMap, clockLines)];
  return () => { clearTimeout(timer); stops.forEach((stop) => stop()); };
}
