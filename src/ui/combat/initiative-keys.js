/**
 * Which slot an arrow key moves an initiative row
 * to. Shared by the vertical tracker and the horizontal combat strip,
 * so both arrow pairs move a row in either list.
 */

const EARLIER = new Set(['ArrowUp', 'ArrowLeft']);
const LATER = new Set(['ArrowDown', 'ArrowRight']);

/**
 * @param {string} key
 * @param {number} index
 * @param {number} count
 * @returns {number | null} the new index, or null when the key does not move the row
 */
export function keyReorderTarget(key, index, count) {
  if (EARLIER.has(key) && index > 0) return index - 1;
  if (LATER.has(key) && index < count - 1) return index + 1;
  return null;
}
