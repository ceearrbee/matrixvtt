/** WCAG contrast gate for the Table look: the inks of each set on its own surfaces, in day, in dark and in High Contrast. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { readTokens, tokenRatio, BODY_PAIRS, STATUS_PAIRS } from './helpers/contrast.js';
import { SETS, shared, highContrast } from './helpers/table-set.js';

/** The icon library is black print, so a portrait needs a light ground. */
const theme = { ...readTokens(readFileSync('src/themes/dark.css', 'utf8')), '--color-black': '#000000' };
const LOOKS = SETS.flatMap(({ name, day, dark }) => [
  [`${name}, day`, { ...theme, ...shared, ...day }],
  [`${name}, dark`, { ...theme, ...shared, ...dark }],
  [`${name}, high contrast`, { ...theme, ...shared, ...day, ...highContrast }],
]);

const SURFACES = ['--color-background-primary', '--color-background-secondary', '--color-background-tertiary'];
const PAPER = SURFACES[0];

const WORDS = [
  ...BODY_PAIRS, ...STATUS_PAIRS, ['--color-text-tertiary', '--color-background-tertiary'],
  ...['info', 'success', 'warning', 'danger'].flatMap((k) => SURFACES.map((s) => [`--color-text-${k}`, s])),
  ...['ink', 'ink-2', 'value', 'danger', 'disabled'].map((k) => [`--table-${k}`, PAPER]),
  ...['info', 'success', 'warning', 'danger'].map((k) => ['--color-text-inverse', `--color-text-${k}`]),
  ['--table-ink', '--table-label'],
  ['--table-value', '--table-chip'],
  ['--table-on-main', '--table-main'],
  ['--table-on-bar', '--table-bar'],
  ['--table-on-surface', '--table-surface'],
  ['--table-on-surface', '--table-on-surface-key'],
  ['--table-on-surface', '--table-foe'],
  ['--table-tray-ink', '--table-tray'],
  ['--table-tray-ink', '--table-tray-raised'],
  ['--table-tray-accent', '--table-tray-deep'],
];
const EDGES = [
  ...SURFACES.map((s) => ['--color-focus', s]),
  ['--table-main-edge', PAPER],
  ['--color-black', '--table-portrait'],
  ['--table-health', PAPER],
  ['--table-health-low', PAPER],
];

describe.each(LOOKS)('%s', (_name, tokens) => {
  it.each(WORDS)('%s on %s reaches 4.5:1', (text, surface) => {
    expect(tokenRatio(tokens, text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(EDGES)('%s on %s reaches 3:1', (edge, surface) => {
    expect(tokenRatio(tokens, edge, surface)).toBeGreaterThanOrEqual(3);
  });
});

it('dark is dark: light ink on a dark paper', () => {
  for (const { day, dark } of SETS) {
    expect(day[PAPER]).not.toBe(dark[PAPER]);
    expect(day['--table-ink']).not.toBe(dark['--table-ink']);
  }
});
