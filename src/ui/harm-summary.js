/**
 * A token's harm as short text, read from the overlays its ruleset draws on
 * the map, so a card shows what the token shows: bars as current/max,
 * pip tracks as ticked/total, badges as their prefix and value.
 */

const ticked = (boxes) => boxes.filter(Boolean).length;
const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);

const READERS = {
  resource_bar: (o, token) => {
    const max = Number(token?.[o.max_field]);
    return max > 0 ? `${Number(token[o.current_field] ?? 0)}/${max}` : null;
  },
  pip_track: (o, token) => {
    const boxes = token?.[o.field];
    return Array.isArray(boxes) ? `${capitalize(o.field)} ${ticked(boxes)}/${o.count ?? boxes.length}` : null;
  },
  badge: (o, token) => (token?.[o.field] ? `${o.prefix ?? ''}${token[o.field]}` : null),
};

/** @returns {string | null} null when the ruleset draws no overlay that has a value here */
export function harmSummary(systemConfig, token) {
  const parts = (systemConfig?.token?.overlays ?? []).map((o) => READERS[o?.kind]?.(o, token)).filter(Boolean);
  return parts.length ? parts.join(' ') : null;
}
