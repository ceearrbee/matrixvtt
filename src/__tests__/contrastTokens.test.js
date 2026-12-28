/**
 * WCAG contrast gate for the four-theme token contract. CI's axe run
 * gates rendered surfaces; this suite gates the token pairs directly
 * so a theme edit cannot ship an unreadable combination.
 *
 * Checked pairs are the system's canonical text-on-surface uses:
 * body text on the three surface levels, and each status color on the
 * surface it labels plus its own tint.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { readTokens, tokenRatio, BODY_PAIRS, STATUS_PAIRS } from './helpers/contrast.js';

const THEMES = ['dark', 'light', 'high-contrast', 'nondescript'];

const parseTokens = (theme) => readTokens(
  readFileSync(`${process.cwd()}/src/themes/${theme}.css`, 'utf8'),
);

for (const theme of THEMES) {
  describe(`${theme} theme contrast`, () => {
    const tokens = parseTokens(theme);

    it.each(BODY_PAIRS)('%s on %s reaches 4.5:1', (text, surface) => {
      const r = tokenRatio(tokens, text, surface);
      expect(r, `${text} on ${surface}`).not.toBeNull();
      expect(r, `${text} on ${surface} = ${r?.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    });

    it.each(STATUS_PAIRS)('%s on %s reaches 4.5:1', (text, surface) => {
      const r = tokenRatio(tokens, text, surface);
      expect(r, `${text} on ${surface}`).not.toBeNull();
      expect(r, `${text} on ${surface} = ${r?.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    });
  });
}

// Danger buttons also sit on the secondary surface: the combat panel and menus.
const nondescriptCss = readFileSync(`${process.cwd()}/src/themes/nondescript.css`, 'utf8');
const nondescriptDark = {
  ...readTokens(nondescriptCss),
  ...readTokens(nondescriptCss.slice(nondescriptCss.indexOf('@media (prefers-color-scheme: dark)'))),
};
const LOOKS = [
  ...THEMES.map((theme) => /** @type {const} */ ([theme, parseTokens(theme)])),
  /** @type {const} */ (['nondescript at night', nondescriptDark]),
];

it.each(LOOKS)('%s keeps the black icon library and the round marks of the sheet visible', (_name, tokens) => {
  const ratio = (mark, ground) => tokenRatio({ ...tokens, '--color-black': '#000000' }, mark, ground);
  expect(ratio('--color-black', '--color-portrait-ground')).toBeGreaterThanOrEqual(3);
  for (const mark of ['--color-text-tertiary', '--color-text-info']) {
    expect(ratio(mark, '--color-background-primary')).toBeGreaterThanOrEqual(3);
  }
});

describe.each(LOOKS)('%s danger button on the secondary surface', (_name, tokens) => {
  it('reaches 4.5:1', () => {
    const onSecondary = { ...tokens, '--color-background-primary': tokens['--color-background-secondary'] };
    expect(tokenRatio(onSecondary, '--color-text-danger', '--color-background-danger')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps its label readable on hover', () => {
    const css = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8');
    const [, ink] = css.match(/\.dbt--danger:hover\s*\{[^}]*[^-]color:\s*var\((--color-[\w-]+)\)/);
    expect(tokenRatio(tokens, ink, '--color-text-danger')).toBeGreaterThanOrEqual(4.5);
  });
});

/**
 * Non-text contrast (WCAG 1.4.11, 3:1). The focus indicator must be
 * discernible in every theme. High Contrast is the one theme whose
 * entire purpose is boundary visibility, so its neutral and status
 * borders are gated too; Dark/Light/Nondescript hairlines are
 * deliberate decorative separation (component identification there
 * comes from fill, ink, and layout) and stay ungated - raising every
 * hairline would repaint the whole almanac aesthetic.
 */
const HC_BORDER_TOKENS = [
  '--color-border-primary', '--color-border-secondary', '--color-border-tertiary',
  '--color-border-info', '--color-border-success', '--color-border-warning', '--color-border-danger',
];

for (const theme of THEMES) {
  describe(`${theme} focus indicator (non-text 3:1)`, () => {
    const tokens = parseTokens(theme);
    it.each([
      '--color-background-primary', '--color-background-secondary', '--color-background-tertiary',
    ])('--color-focus on %s reaches 3:1', (surface) => {
      const r = tokenRatio(tokens, '--color-focus', surface);
      expect(r, `--color-focus on ${surface}`).not.toBeNull();
      expect(r, `--color-focus on ${surface} = ${r?.toFixed(2)}`).toBeGreaterThanOrEqual(3);
    });
  });
}

describe('high-contrast borders (non-text 3:1)', () => {
  const tokens = parseTokens('high-contrast');
  it.each(HC_BORDER_TOKENS)('%s reaches 3:1 on the primary background', (border) => {
    const r = tokenRatio(tokens, border, '--color-background-primary');
    expect(r, `${border} = ${r?.toFixed(2)}`).toBeGreaterThanOrEqual(3);
  });
});

// The token pairs above only hold while nothing dims the text. A done
// next-steps chip faded its tertiary text with opacity to 2.6:1 in the
// light theme; the line-through already says it is done.
describe('done next-steps chips keep their text contrast', () => {
  it('the done chip is not faded with opacity', () => {
    const css = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8');
    const rule = css.match(/\.next-steps__chip\[data-done="true"\]\s*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule[1]).not.toMatch(/opacity/);
  });
});
