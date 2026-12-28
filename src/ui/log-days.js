/** Which day a story entry belongs to, in words. Pure. */

const DAY_MS = 86_400_000;

/** @param {number} at @param {number} [now] */
export function dayLabel(at, now = Date.now()) {
  const day = new Date(at).toDateString();
  if (day === new Date(now).toDateString()) return 'Today';
  // Noon keeps a 23 or 25 hour day from skipping one.
  if (day === new Date(new Date(now).setHours(12) - DAY_MS).toDateString()) return 'Yesterday';
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Date(at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}

/**
 * Answers, entry by entry down the page, which day line goes above it, or
 * null. A story of today only gets none.
 * @param {number} [now]
 */
export function dayLines(now = Date.now()) {
  let shown = dayLabel(now, now);
  return (at) => {
    if (!Number.isFinite(at)) return null;
    const label = dayLabel(at, now);
    if (label === shown) return null;
    shown = label;
    return label;
  };
}
