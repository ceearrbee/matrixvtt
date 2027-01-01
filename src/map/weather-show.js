/**
 * Draws moving weather. Loaded on demand.
 *
 * Each kind is a few see-through sheets that repeat in both directions and
 * drift at their own speed. A sheet is painted once, so a frame is only
 * two fills. Sizes are in map squares, speeds in squares per second.
 */
import Konva from 'konva';
import { prefersReducedMotion } from '../utils/reduced-motion.js';
import { makeRng } from './generators/rng.js';

/** The side of a sheet in its own units, and the sizes in pixels it is painted in. */
const TILE_PX = 512;
const PAINTED_PX = [128, 256, 512];
/** Just under 1/20 s, so that a screen with 60 frames a second draws every third one. */
const FRAME_MS = 49.5;

/** Paints at a place and at its copies past each side, so the sheet repeats without a seam. */
function repeated(ctx, x, y, paint) {
  for (const dx of [-TILE_PX, 0, TILE_PX]) {
    for (const dy of [-TILE_PX, 0, TILE_PX]) {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      paint();
      ctx.restore();
    }
  }
}

function scatter(ctx, count, paintOne) {
  const rng = makeRng(`weather-${count}`);
  for (let i = 0; i < count; i += 1) {
    const size = rng();
    repeated(ctx, rng() * TILE_PX, rng() * TILE_PX, () => paintOne(size));
  }
}

/** A streak has a dark side, so it shows on snow and on white paper too. */
const streaks = (count, slant) => (ctx) => scatter(ctx, count, (size) => {
  const length = 26 + size * 34;
  const line = (x, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + length * slant, length);
    ctx.stroke();
  };
  line(2.2, 'rgba(40, 55, 75, 0.35)');
  line(0, 'rgba(225, 236, 250, 0.7)');
});

function softDot(ctx, radius, stops) {
  const paint = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  for (const [at, color] of stops) paint.addColorStop(at, color);
  ctx.fillStyle = paint;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
}

const FLAKE = [[0, 'rgba(255, 255, 255, 0.95)'], [0.55, 'rgba(255, 255, 255, 0.85)'], [0.75, 'rgba(90, 110, 140, 0.25)'], [1, 'rgba(90, 110, 140, 0)']];
const flakes = (count) => (ctx) => scatter(ctx, count, (size) => softDot(ctx, 3 + size * 4, FLAKE));

const BANK = [[0, 'rgba(236, 239, 243, 0.22)'], [0.5, 'rgba(236, 239, 243, 0.1)'], [1, 'rgba(236, 239, 243, 0)']];
const banks = (count) => (ctx) => scatter(ctx, count, (size) => softDot(ctx, 90 + size * 110, BANK));

/** `squares` is the side of a sheet, `drift` its speed across and down, `sway` how far it swings. */
export const WEATHER = {
  rain: [
    { squares: 7, drift: [-1.6, 8], paint: streaks(46, -0.2) },
    { squares: 11, drift: [-2.2, 11], paint: streaks(38, -0.2) },
  ],
  storm: [
    { squares: 7, drift: [-5.6, 14], paint: streaks(90, -0.4) },
    { squares: 11, drift: [-7.2, 18], paint: streaks(74, -0.4) },
  ],
  snow: [
    { squares: 9, drift: [0.15, 0.7], sway: 0.35, paint: flakes(60) },
    { squares: 14, drift: [-0.1, 1.1], sway: 0.6, paint: flakes(52) },
  ],
  fog: [
    { squares: 16, drift: [0.3, 0.06], paint: banks(12) },
    { squares: 23, drift: [-0.2, 0.1], paint: banks(10) },
  ],
};

/** The sheet painted about as large as it is shown. A pattern shrunk further breaks its thin lines into dots. */
function tileFor({ tiles, paint }, shownPx) {
  const size = PAINTED_PX.find((px) => px >= shownPx) ?? TILE_PX;
  if (!tiles.has(size)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.scale(size / TILE_PX, size / TILE_PX);
    paint(ctx);
    tiles.set(size, canvas);
  }
  return tiles.get(size);
}

function drawSheet(ctx, sheet, { width, height, cellPx }, seconds) {
  const { squares, drift, sway = 0 } = sheet;
  const tile = tileFor(sheet, squares * cellPx * ctx.getTransform().a);
  const scale = (squares * cellPx) / tile.width;
  const place = (moved) => (moved % squares) * cellPx;
  const x = place(drift[0] * seconds + Math.sin(seconds * 0.7 + squares) * sway);
  const y = place(drift[1] * seconds);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(-x / scale, -y / scale, width / scale, height / scale);
  ctx.restore();
}

export function createWeatherShow(layer) {
  let scene = null;
  let sheets = [];
  let shownAt = 0;

  layer.add(new Konva.Shape({
    listening: false,
    sceneFunc: (context) => {
      for (const sheet of sheets) drawSheet(context._context, sheet, scene, shownAt / 1000);
    },
  }));

  /** Returns false to tell Konva the frame needs no redraw. A hidden tab gets no frames at all. */
  function tick({ time }) {
    if (time - shownAt < FRAME_MS || prefersReducedMotion()) return false;
    shownAt = time;
    return true;
  }
  const animation = new Konva.Animation(tick, layer);

  function play(next) {
    if (next?.weather !== scene?.weather) {
      sheets = (WEATHER[next?.weather] ?? []).map((s) => ({ ...s, tiles: new Map() }));
    }
    scene = next;
    layer.visible(sheets.length > 0);
    if (sheets.length > 0) animation.start();
    else animation.stop();
    layer.batchDraw();
  }

  return { play, tick };
}
