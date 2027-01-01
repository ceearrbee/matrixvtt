/** The worn paper a map is printed on in the Table look: bare rim, pale edge, clear middle. */
import { describe, it, expect } from 'vitest';
import { MARGIN, paperPixels } from '../map/paper-sheet.js';

const K = 20;
const W = 12;
const H = 10;
const { data, width } = paperPixels({ w: W, h: H, k: K, seed: 3, colour: '#ecebe7' });
const at = (x, y) => {
  const i = (Math.round((y + MARGIN) * K) * width + Math.round((x + MARGIN) * K)) * 4;
  return { rgb: [...data.slice(i, i + 3)], alpha: data[i + 3] / 255 };
};
/** The mean cover along the top side, away from the corners and the folds. */
const coverAt = (y) => {
  const spots = Array.from({ length: 30 }, (_, i) => at(3.7 + i * 0.05, y).alpha);
  return spots.reduce((a, b) => a + b, 0) / spots.length;
};

describe('paperPixels', () => {
  it('leaves the middle of the map clear and covers the bare rim', () => {
    expect(at(W / 2, H / 2).alpha).toBe(0);
    expect(coverAt(-0.08)).toBeGreaterThan(0.95);
  });

  it('pales the print smoothly toward the rim', () => {
    const covers = [0.3, 0.8, 1.6, 3].map(coverAt);
    expect(covers).toEqual([...covers].sort((a, b) => b - a));
    expect(covers[1]).toBeCloseTo(0.42 * Math.exp(-1), 1);
  });

  it('is rubbed off more at a corner than along a side', () => {
    expect(at(0.15, 0.15).alpha).toBeGreaterThan(coverAt(0.4));
  });

  it('takes the colour of the look', () => {
    const [r, , b] = at(4, -0.08).rgb;
    expect(Math.abs(r - 0xec)).toBeLessThan(25);
    expect(r).toBeGreaterThanOrEqual(b);
  });

  it('gives the same sheet for the same seed, and another for another seed', () => {
    const again = (seed) => paperPixels({ w: W, h: H, k: K, seed, colour: '#ecebe7' }).data;
    expect(again(3)).toEqual(data);
    expect(again(4)).not.toEqual(data);
  });
});
