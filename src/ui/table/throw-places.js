/** Where the dice of a throw land, in percent of the window. Apart from each other, and above the result card. */

const SPOTS = [[18, 26], [42, 16], [62, 48], [84, 36], [28, 48], [70, 16]];
const JITTER = 3;

/** @param {number} count at most six @param {() => number} [random] */
export function throwPlaces(count, random = Math.random) {
  const first = Math.floor(random() * SPOTS.length);
  const about = (centre, spread) => centre + (random() * 2 - 1) * spread;
  return Array.from({ length: count }, (_, i) => {
    const [x, y] = SPOTS[(first + i) % SPOTS.length];
    return { x: about(x, JITTER), y: about(y, JITTER) };
  });
}
