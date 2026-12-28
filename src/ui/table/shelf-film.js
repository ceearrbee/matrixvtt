/** The movement of an object on the shelf: a few pictures in one file, three in a row. Pure, so tests need no DOM. */

export const FILM = Object.freeze({ FRAMES: 6, COLUMNS: 3, FRAME_MS: 45 });

/** One frame nearer to the one that is wanted. */
export const stepTowards = (at, wanted) => at + Math.sign(wanted - at);

/** Where the file lies when it shows one frame, as a `background-position`. */
export function frameSpot(frame) {
  const rows = Math.ceil(FILM.FRAMES / FILM.COLUMNS);
  const share = (n, of) => `${(n * 100) / (of - 1)}%`;
  return `${share(frame % FILM.COLUMNS, FILM.COLUMNS)} ${share(Math.floor(frame / FILM.COLUMNS), rows)}`;
}

/**
 * Lays words on the surface of an object, as one frame shows it.
 * @param {number[]} place one cm along the surface, one cm down it, and the origin, in units of the shelf
 */
export function wordTransform([ax, ay, bx, by, x, y]) {
  // Words are set at ten units to the cm, so that no browser meets a font too small to draw.
  const turn = [ax, ay, bx, by].map((n) => +(n / 10).toFixed(4));
  return `translate(calc(${x} * var(--unit)), calc(${y} * var(--unit))) matrix(${turn.join(', ')}, 0, 0)`;
}

/** The places of the words in one frame. An object whose words stay put lists them once. */
export const placesAt = (places, frame) => places?.[Math.min(frame, places.length - 1)] ?? {};
