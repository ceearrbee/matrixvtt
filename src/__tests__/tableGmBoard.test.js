/** The GM screen is a wooden board with papers and a dice well, lit by one lamp. Every material comes from a token. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(`${process.cwd()}/src/ui/${name}`, 'utf8');
const tokens = read('table/table-tokens.css');
const screen = read('table/gm-screen.css');
const materials = read('table/materials.css');
const seat = read('table/seat.css');

/** The declarations of the first rule whose selector is exactly `selector`. */
const ruleOf = (css, selector) => {
  const at = css.indexOf(`${selector} {`);
  if (at === -1) throw new Error(`no rule for ${selector}`);
  return css.slice(at, css.indexOf('}', at));
};
const THEMES = [
  ':root:has([data-shell="table"])',
  ':root[data-theme="light"]:has([data-shell="table"])',
  ':root:not([data-theme]):has([data-shell="table"])',
];

describe.each([['gm-screen.css', screen], ['seat.css', seat], ['materials.css', materials]])('%s', (_name, css) => {
  it('holds no picture and no colour function, so another look can swap them through tokens', () => {
    expect(css.match(/url\(|rgba?\(|hsla?\(/g) ?? []).toEqual([]);
  });
});

describe('the board', () => {
  it('grows in a fight so the turn marker under the dice stays on screen', () => {
    expect(ruleOf(screen, '[data-shell="table"] .gm-screen:has(.turn-marker)')).toMatch(/height: 290px/);
  });

  it('is table wood under a dark wash, from tokens', () => {
    const board = ruleOf(screen, '[data-shell="table"] .gm-screen');
    expect(board).toContain('var(--table-board-wash)');
    expect(board).toContain('var(--table-wood-image)');
    expect(tokens).toMatch(/--table-wood-image: url\("\/backgrounds\/tiles\/wood-plank\.webp"\);/);
    expect(tokens).not.toContain('--table-board:');
  });

  it('washes the wood lighter by day than by evening', () => {
    const alpha = (selector) => Number(ruleOf(tokens, selector).match(/--table-board-wash: rgba\([^)]*, ([\d.]+)\)/)[1]);
    expect(alpha(':root[data-theme="light"]:has([data-shell="table"])')).toBeLessThan(alpha(':root:has([data-shell="table"])'));
  });

  it('gives the auto theme the same day board and paper as the light theme', () => {
    const own = (selector) => ruleOf(tokens, selector).match(/--table-(?:board-wash|screen-paper): [^;]+;/g);
    expect(own(THEMES[2])).toEqual(own(THEMES[1]));
    expect(own(THEMES[1])).toHaveLength(2);
  });

  it('has no fold lines and its papers lie flat', () => {
    expect(screen).not.toMatch(/gm-screen__panel \+ \.gm-screen__panel::after/);
    expect(screen).not.toMatch(/rotate:|--table-rules/);
    expect(ruleOf(screen, '[data-shell="table"] .gm-screen__papers > .gm-screen__panel')).toContain('var(--table-screen-paper)');
  });

  it.each(THEMES.slice(0, 2))('gives its papers a material in %s', (selector) => {
    const block = ruleOf(tokens, selector);
    expect(block).toMatch(/--table-screen-paper:/);
  });
});

describe('the dice well', () => {
  it('is a recess lined with cloth, from tokens', () => {
    const well = ruleOf(screen, '[data-shell="table"] .gm-screen .dice-tray.table-plastic');
    expect(well).toContain('var(--table-well-lining)');
    expect(well).toContain('var(--table-well-cut)');
  });

  it('takes the felt roll area out of its own box', () => {
    const felt = ruleOf(screen, '[data-shell="table"] .gm-screen .felt');
    expect(felt).toMatch(/background: none;/);
    expect(felt).toMatch(/box-shadow: none;/);
  });
});

describe('the lamp', () => {
  it('lies over the table, lets every press through, and takes its light from a token', () => {
    const lamp = ruleOf(materials, '[data-shell="table"] .table-surface::after');
    expect(lamp).toMatch(/position: fixed;/);
    expect(lamp).toMatch(/pointer-events: none;/);
    expect(lamp).toContain('background: var(--table-lamp);');
    expect(lamp).toContain('z-index: var(--z-floating);');
  });

  it('darkens the corners by at most 22 percent', () => {
    const dark = Number(ruleOf(tokens, THEMES[0]).match(/--table-lamp-dark: rgba\(0, 0, 0, ([\d.]+)\)/)[1]);
    expect(dark).toBeGreaterThan(0);
    expect(dark).toBeLessThanOrEqual(0.22);
  });

  it('is off in High Contrast', () => {
    expect(ruleOf(tokens, ':root[data-theme="high-contrast"]:has([data-shell="table"])')).toContain('--table-lamp: none;');
  });
});
