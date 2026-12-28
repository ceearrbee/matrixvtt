/** The film of a throw, and the numbers the page prints on it. Pure, so tests need no DOM. */

const upTo = (n) => Array.from({ length: n }, (_, i) => String(i + 1));
const PER_ROW = 6;
export const FRAME_MS = 1000 / 30;

/** The body a die is thrown as, and what its faces say. The first and the last lie on opposite sides, and so on inwards. */
export const DICE = Object.freeze({
  2: { body: 6, digits: 39, faces: ['1', '1', '1', '2', '2', '2'] },
  3: { body: 6, digits: 39, faces: ['1', '1', '2', '2', '3', '3'] },
  4: { body: 4, digits: 23, faces: upTo(4) },
  5: { body: 10, digits: 22, faces: ['1', '1', '2', '2', '3', '3', '4', '4', '5', '5'] },
  6: { body: 6, digits: 39, faces: upTo(6) },
  8: { body: 8, digits: 25, faces: upTo(8) },
  10: { body: 10, digits: 22, faces: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] },
  12: { body: 12, digits: 24, faces: upTo(12) },
  20: { body: 20, digits: 15, faces: upTo(20) },
  100: { body: 10, digits: 18, faces: ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'] },
  f: { body: 6, digits: 55, faces: ['+', '+', '', '', '−', '−'] },
});
/** Any other die lies as a d20 with nothing on it but its result. */
const OTHER = { body: 20, digits: 15, faces: [] };
const dieOf = (sides) => DICE[sides] ?? OTHER;

export const bodyOf = (sides) => dieOf(sides).body;
export const digitsOf = (sides) => dieOf(sides).digits;

/** Dice of one body take turns between its two throws, so a pair does not move alike. */
export const filmOf = (sides, before) => `d${bodyOf(sides)}${'ab'[before % 2]}`;

/** What stands on each face (each corner of a d4) when the throw ends on `result`. */
export function facesOnDie({ top, opposite }, sides, result) {
  const { faces } = dieOf(sides);
  const count = opposite?.length ?? 4;
  const wanted = faces.indexOf(result);
  if (wanted === -1) return Array.from({ length: count }, (_, i) => (i === top ? result : ''));
  const across = opposite ?? [];
  /** @type {number[]} */
  const on = [];
  let next = 0;
  for (let i = 0; i < count; i += 1) {
    if (on[i] !== undefined) continue;
    on[i] = next;
    if (opposite) on[across[i]] = count - 1 - next;
    next += 1;
  }
  // The result trades places with what lay on top, and so do the faces across from them.
  const from = on.indexOf(wanted);
  const above = on[top];
  on[from] = above;
  if (opposite) on[across[from]] = count - 1 - above;
  on[top] = wanted;
  if (opposite) on[across[top]] = count - 1 - wanted;
  return on.map((i) => faces[i]);
}

/** A 6 and a 9 look alike upside down, so a die that has both marks them with a dot. */
export const printed = (sides, text) => (bodyOf(sides) > 9 && ['6', '9'].includes(text) ? `${text}.` : text);

/** Where the file lies when it shows one frame, as a `background-position`. */
export function spotOf(frame, count) {
  const rows = Math.ceil(count / PER_ROW);
  return `${((frame % PER_ROW) * 100) / (PER_ROW - 1)}% ${(Math.floor(frame / PER_ROW) * 100) / (rows - 1)}%`;
}

const at = (x, y) => `translate(calc(${x} * var(--unit)), calc(${y} * var(--unit)))`;
export const moved = ([x, y]) => at(x, y);

/** Lays a number on its face: its middle, the way it reads, and the way it stands. The steep sides of a d4 get tall ones. */
export function markTransform([, x, y, rightX, rightY, upX, upY], sides) {
  const tall = bodyOf(sides) === 4 ? 2 : 1;
  return `${at(x, y)} matrix(${rightX}, ${rightY}, ${-upX * tall}, ${-upY * tall}, 0, 0)`;
}
