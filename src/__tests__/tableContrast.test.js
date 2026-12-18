/** WCAG contrast gate for the Table look: the theme's ink on Table's own surfaces, by evening and day. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { readTokens, tokenRatio, underOverlay, BODY_PAIRS, STATUS_PAIRS } from './helpers/contrast.js';

const read = (path) => readFileSync(`${process.cwd()}/src/${path}`, 'utf8');
const css = read('ui/table/table-tokens.css');
const dark = readTokens(read('themes/dark.css'));
const light = { ...dark, ...readTokens(read('themes/light.css')) };

/** The declarations of the rule whose selector is exactly `selector`. */
function blockOf(selector) {
  const at = css.indexOf(`${selector} {`);
  if (at === -1) throw new Error(`no rule for ${selector}`);
  return css.slice(at, css.indexOf('}', at));
}

const surfacesOf = (selector) => readTokens(blockOf(selector));
const evening = { ...dark, ...surfacesOf(':root:has([data-shell="table"])') };
const dayOverride = surfacesOf(':root[data-theme="light"]:has([data-shell="table"])');
const day = { ...light, ...dayOverride };

const SURFACES = ['--color-background-primary', '--color-background-secondary', '--color-background-tertiary'];

describe.each([['evening', evening], ['day', day]])('%s', (_name, tokens) => {
  it.each([...BODY_PAIRS, ...STATUS_PAIRS, ['--color-text-tertiary', '--color-background-tertiary'],
    ...['info', 'success', 'warning', 'danger'].flatMap((k) => SURFACES.map((s) => [`--color-text-${k}`, s]))])(
    '%s on %s reaches 4.5:1', (text, surface) => {
      expect(tokenRatio(tokens, text, surface)).toBeGreaterThanOrEqual(4.5);
    });

  it.each(SURFACES)('the focus ring on %s reaches 3:1', (surface) => {
    expect(tokenRatio(tokens, '--color-focus', surface)).toBeGreaterThanOrEqual(3);
  });
});

/** The palette a plastic object swaps in, with its own names resolved from the tokens file. */
const plastic = { '--color-background-primary': evening['--color-background-primary'] };
for (const [, name, value] of css.matchAll(/(--table-[\w-]+):\s*(#[0-9a-f]{6});/g)) plastic[`--color-${name.slice(2)}`] ??= value;
plastic['--color-white'] = '#ffffff';

describe('objects with a colour of their own', () => {
  it.each([
    ['--color-table-plastic-ink', '--color-table-plastic'],
    ['--color-table-plastic-ink', '--color-table-plastic-raised'],
    ['--color-table-plastic-accent', '--color-table-plastic-deep'],
    ['--color-table-plastic-ink', '--color-table-mat'],
    ['--color-white', '--color-table-key'],
  ])('%s on %s reaches 4.5:1', (text, surface) => {
    expect(tokenRatio(plastic, text, surface)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('table tokens', () => {
  it('gives the auto theme the same day surfaces as the light theme', () => {
    expect(surfacesOf(':root:not([data-theme]):has([data-shell="table"])')).toEqual(dayOverride);
  });
});

describe('the lamp over text', () => {
  const lamp = (end) => css.match(new RegExp(`--table-lamp-${end}: (rgba\\([^)]*\\));`))[1];
  const pairs = [...BODY_PAIRS, ...['info', 'success', 'warning', 'danger'].map((k) => [`--color-text-${k}`, '--color-background-primary'])];

  describe.each([['evening', evening], ['day', day]])('%s', (_name, tokens) => {
    describe.each(['dark', 'warm'])('under the %s end of the lamp', (end) => {
      it.each(pairs)('%s on %s reaches 4.5:1', (text, surface) => {
        expect(tokenRatio(underOverlay(tokens, lamp(end)), text, surface)).toBeGreaterThanOrEqual(4.5);
      });
    });
  });
});
