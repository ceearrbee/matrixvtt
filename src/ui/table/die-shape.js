/** The outline of a die and its facets in a 32 by 32 box. `light` runs from -0.5 (dark) to 0.5 (bright). */
const OUTLINES = {
  4: [[16, 3], [30, 28], [2, 28]],
  6: [[4, 4], [28, 4], [28, 28], [4, 28]],
  f: [[4, 4], [28, 4], [28, 28], [4, 28]],
  8: [[16, 2], [29, 16], [16, 30], [3, 16]],
  10: [[16, 2], [30, 14], [16, 30], [2, 14]],
  12: [[16, 2], [30, 12], [25, 28], [7, 28], [2, 12]],
};
const HEXAGON = [[16, 2], [29, 9], [29, 23], [16, 30], [3, 23], [3, 9]];
const FRONT_TRIANGLE = [[16, 8], [24.5, 21.5], [7.5, 21.5]];
const FRONT_SIZE = 0.66;
// The number is white, so the face under it is darkened.
const FRONT_LIGHT = -0.24;

const toPoints = (corners) => corners.map((c) => c.map((n) => +n.toFixed(1)).join()).join(' ');

function middle(corners) {
  const sum = (axis) => corners.reduce((total, c) => total + c[axis], 0) / corners.length;
  return [sum(0), sum(1)];
}

// Light falls from the top left.
function facet(corners, centre) {
  const [x, y] = middle(corners);
  const light = ((centre[0] - x) * 0.6 + (centre[1] - y)) * 0.028;
  return { points: toPoints(corners), light: +Math.max(-0.5, Math.min(0.5, light)).toFixed(2) };
}

function icosahedronSides(o, t) {
  return [
    [o[0], o[1], t[0]], [o[1], t[1], t[0]], [o[1], o[2], t[1]],
    [o[2], o[3], t[1]], [o[3], t[2], t[1]], [o[3], o[4], t[2]],
    [o[4], o[5], t[2]], [o[5], t[0], t[2]], [o[5], o[0], t[0]],
  ];
}

export function dieShape(sides) {
  const outline = OUTLINES[sides] ?? HEXAGON;
  const centre = middle(outline);
  const front = outline === HEXAGON
    ? FRONT_TRIANGLE
    : outline.map(([x, y]) => [centre[0] + (x - centre[0]) * FRONT_SIZE, centre[1] + (y - centre[1]) * FRONT_SIZE]);
  const around = outline === HEXAGON
    ? icosahedronSides(outline, front)
    : outline.map((corner, i) => {
      const next = (i + 1) % outline.length;
      return [corner, outline[next], front[next], front[i]];
    });
  return {
    outline: toPoints(outline),
    facets: [...around.map((corners) => facet(corners, centre)), { points: toPoints(front), light: FRONT_LIGHT }],
  };
}
