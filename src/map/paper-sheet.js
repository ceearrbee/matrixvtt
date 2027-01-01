/**
 * The paper a map is printed on in the Table look. Loaded on demand.
 *
 * Hands rub a sheet at its corners and where its folds meet the rim, so the
 * print goes there first. The rest of the outer part is only a little paler,
 * and the rim is a plain cut with a few dents. Lengths are in map squares.
 */

/** How far the bare paper reaches past the map. */
export const MARGIN = 0.22;
/** How fast the paling falls off, and how far in it is computed at all. */
const WEAR = 0.8;
const REACH = WEAR * 5;
const MAX_PX_PER_SQUARE = 48;
const MAX_SIDE_PX = 1700;
const KEPT_SHEETS = 8;

/** Room for the shadow around a sheet, and its soft, coarse picture. */
const SHADOW_ROOM = 1.5;
const SHADOW_PX_PER_SQUARE = 12;

const LATTICE = 256;
const lattice = makeLattice();

function makeLattice() {
  const values = new Float32Array(LATTICE * LATTICE);
  let state = 0x9e3779b9;
  for (let i = 0; i < values.length; i++) {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0;
    values[i] = ((state ^ (state >>> 14)) >>> 0) / 0x100000000;
  }
  return values;
}

const valueAt = (i, j) => lattice[(j & (LATTICE - 1)) * LATTICE + (i & (LATTICE - 1))];
const ease = (t) => t * t * (3 - 2 * t);

/** Smooth random values from 0 to 1, so that wear comes in patches. */
function soft(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const a = ease(x - i);
  const b = ease(y - j);
  const top = valueAt(i, j) * (1 - a) + valueAt(i + 1, j) * a;
  const bottom = valueAt(i, j + 1) * (1 - a) + valueAt(i + 1, j + 1) * a;
  return top * (1 - b) + bottom * b;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const bump = (v, at, size) => Math.exp(-((v - at) ** 2) / (2 * size * size));

/** Where the folds meet the side: three across the map, one along it. */
function foldsAt(run, length, isLongSide) {
  const middle = bump(run, length / 2, 0.45);
  return isLongSide ? middle + bump(run, length / 4, 0.35) + bump(run, length * 0.75, 0.35) : middle;
}

/** How much of the print the paper covers at a point, and how dark the paper is there. */
function paperAt(x, y, w, h, seed, grain) {
  const inside = Math.min(x, y, w - x, h - y);
  const isTopOrBottom = Math.min(y, h - y) < Math.min(x, w - x);
  const side = isTopOrBottom ? (y < h / 2 ? 0 : 1) : (x < w / 2 ? 2 : 3);
  const run = isTopOrBottom ? x : y;
  const corner = Math.hypot(Math.min(x, w - x) + MARGIN, Math.min(y, h - y) + MARGIN);
  const folds = foldsAt(run, isTopOrBottom ? w : h, isTopOrBottom);
  const depth = Math.max(0, inside);

  const fibre = soft(x * 17 + seed, y * 11) * 0.45 + soft(x * 9, y * 23 + seed) * 0.35 + grain * 0.2;
  const pale = 0.42 * Math.exp(-depth / WEAR);
  const held = Math.max(0, soft(run * 0.31 + side * 19 + seed, seed) - 0.62) * 2.2;
  const rubbed = 1.25 * Math.exp(-corner / 0.75) + 0.6 * folds * Math.exp(-depth / 0.5)
    + held * Math.exp(-depth / 0.35) + 0.5 * Math.exp(-depth / 0.07);
  const lost = clamp01((rubbed - 0.25 - fibre * 0.75) * 2.2);

  const nick = Math.max(0, soft(run * 1.7 + side * 31 + seed, 3) - 0.9) * 0.9;
  const dent = nick + soft(run * 0.16 + side * 7, seed) * 0.045 + folds * 0.03;
  const rim = inside + MARGIN - dent - Math.max(0, 0.16 - corner) * 0.8;
  return {
    cover: inside < 0 ? 1 : Math.max(pale, lost),
    rim,
    tone: 1 + (fibre - 0.5) * 0.05 - Math.exp(-Math.max(0, rim) * 14) * 0.13,
  };
}

/** The pixels of a sheet over a map of `w` by `h` squares, at `k` pixels a square. */
export function paperPixels({ w, h, k, seed, colour }) {
  const width = Math.round((w + 2 * MARGIN) * k);
  const height = Math.round((h + 2 * MARGIN) * k);
  const data = new Uint8ClampedArray(width * height * 4);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  const clearFrom = Math.ceil((REACH + MARGIN) * k);
  for (let py = 0; py < height; py++) {
    const isInMiddleRows = py > clearFrom && py < height - clearFrom;
    for (let px = 0; px < width; px++) {
      if (isInMiddleRows && px === clearFrom && width - clearFrom > px) px = width - clearFrom;
      const { cover, rim, tone } = paperAt(px / k - MARGIN, py / k - MARGIN, w, h, seed, valueAt(px, py));
      const i = (py * width + px) * 4;
      data[i] = r * tone;
      data[i + 1] = g * tone;
      data[i + 2] = b * tone;
      data[i + 3] = cover * clamp01(rim * k * 0.8) * 255;
    }
  }
  return { data, width, height };
}

const sheets = new Map();

/** A sheet for one map, computed once. The seed comes from the map, so its wear stays its own. */
export function paperSheet(mapId, w, h, colour) {
  const key = `${mapId}|${w}x${h}|${colour}`;
  const kept = sheets.get(key);
  if (kept) return kept;
  const k = Math.min(MAX_PX_PER_SQUARE, MAX_SIDE_PX / Math.max(w, h));
  const seed = [...mapId].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 199, 7);
  const { data, width, height } = paperPixels({ w, h, k, seed, colour });
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  sheets.set(key, canvas);
  if (sheets.size > KEPT_SHEETS) sheets.delete(sheets.keys().next().value);
  return canvas;
}

/** Lays a sheet over a map whose top left corner is at 0, 0. `px` is the length of a square there. */
export function drawSheet(ctx, sheet, w, h, px) {
  ctx.drawImage(sheet, -MARGIN * px, -MARGIN * px, (w + 2 * MARGIN) * px, (h + 2 * MARGIN) * px);
}

/** One dash and its gap, the drawn part of it, and how thick the ink is. */
const TRAIL_STEP = 0.42;
const TRAIL_DASH = 0.55;
const TRAIL_WIDTH = 0.075;
/** The ink reaches this far onto the bare rim. */
const TRAIL_MARGIN = MARGIN * 0.4;

/**
 * A faded, slightly swaying trail between two points, printed on both sheets.
 * The wood between them stays bare. Dark ink on the active map, bleached on the copy.
 */
export function drawInkTrail(ctx, from, to, active, copy, px) {
  const isOn = (p, x, y, { w, h }, room) => p.x > x - room && p.x < x + w + room && p.y > y - room && p.y < y + h + room;
  const isOnSheet = (p) => isOn(p, 0, 0, active, TRAIL_MARGIN) || isOn(p, copy.x, copy.y, copy, TRAIL_MARGIN);
  const isAcross = copy.side === 'left' || copy.side === 'right';
  const steps = Math.round(Math.hypot(to.x - from.x, to.y - from.y) / TRAIL_STEP);
  const pointAt = (step) => {
    const t = step / steps;
    const sway = (soft(step * 0.22, copy.x + 9) - 0.5) * 0.7 * Math.sin(Math.PI * t);
    return { x: from.x + (to.x - from.x) * t + (isAcross ? 0 : sway), y: from.y + (to.y - from.y) * t + (isAcross ? sway : 0) };
  };
  ctx.lineCap = 'round';
  ctx.lineWidth = TRAIL_WIDTH * px;
  for (let i = 1; i < steps; i++) {
    const a = pointAt(i);
    const b = pointAt(i + TRAIL_DASH);
    if (!isOnSheet(a) || !isOnSheet(b)) continue;
    const worn = 0.45 + 0.55 * soft(i * 0.6, copy.y + 3);
    ctx.strokeStyle = isOn(a, 0, 0, active, 0) ? `rgba(44, 32, 28, ${0.42 * worn})` : `rgba(226, 218, 204, ${0.3 * worn})`;
    ctx.beginPath();
    ctx.moveTo(a.x * px, a.y * px);
    ctx.lineTo(b.x * px, b.y * px);
    ctx.stroke();
  }
}

const shadows = new Map();

/** The shadow a sheet throws on the table. `lift` is 1 for a neighbour, more for the active map. */
export function drawSheetShadow(ctx, w, h, px, lift) {
  const key = `${w}x${h}x${lift}`;
  if (!shadows.has(key)) shadows.set(key, paintShadow(w, h, lift));
  if (shadows.size > KEPT_SHEETS) shadows.delete(shadows.keys().next().value);
  ctx.drawImage(shadows.get(key), -SHADOW_ROOM * px, -SHADOW_ROOM * px, (w + 2 * SHADOW_ROOM) * px, (h + 2 * SHADOW_ROOM) * px);
}

function paintShadow(w, h, lift) {
  const k = SHADOW_PX_PER_SQUARE;
  const canvas = document.createElement('canvas');
  canvas.width = (w + 2 * SHADOW_ROOM) * k;
  canvas.height = (h + 2 * SHADOW_ROOM) * k;
  const ctx = canvas.getContext('2d');
  const edge = MARGIN - 0.1;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 0.32 * k * lift;
  ctx.shadowOffsetX = 0.16 * k * lift;
  ctx.shadowOffsetY = 0.22 * k * lift;
  ctx.fillRect((SHADOW_ROOM - edge) * k, (SHADOW_ROOM - edge) * k, (w + 2 * edge) * k, (h + 2 * edge) * k);
  return canvas;
}
