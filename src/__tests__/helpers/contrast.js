/** WCAG contrast math and the canonical text-on-surface pairs, shared by the theme and Table gates. */

/** The first value of each --color-* token in a piece of CSS. */
export function readTokens(css) {
  const tokens = {};
  for (const [, name, value] of css.matchAll(/(--color-[\w-]+)\s*:\s*([^;]+);/g)) {
    if (!(name in tokens)) tokens[name] = value.trim();
  }
  return tokens;
}

function resolve(tokens, name, depth = 0) {
  const value = tokens[name];
  if (!value || depth > 5) return null;
  const alias = value.match(/^var\((--color-[\w-]+)\)$/);
  return alias ? resolve(tokens, alias[1], depth + 1) : value;
}

function parseColor(value) {
  if (!value) return null;
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const hex3 = value.match(/^#([0-9a-f]{3})$/i);
  if (hex3) {
    const [r, g, b] = hex3[1].split('').map((c) => parseInt(c + c, 16));
    return { r, g, b, a: 1 };
  }
  const inner = value.match(/^rgba?\(([^)]*)\)$/);
  if (inner) {
    const parts = inner[1].split(',').map((p) => Number(p.trim()));
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] === undefined ? 1 : parts[3] };
    }
  }
  return null;
}

function compositeOver(fg, bg) {
  const a = fg.a + bg.a * (1 - fg.a);
  const mix = (f, b) => (f * fg.a + b * bg.a * (1 - fg.a)) / (a || 1);
  return { r: mix(fg.r, bg.r), g: mix(fg.g, bg.g), b: mix(fg.b, bg.b), a };
}

function luminance({ r, g, b }) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Contrast of a (possibly translucent) text token over a (possibly
 * translucent) surface token, both composited over the theme's primary
 * background, which is what actually sits behind them at runtime.
 */
export function tokenRatio(tokens, textName, surfaceName) {
  const base = parseColor(resolve(tokens, '--color-background-primary'));
  const surfaceRaw = parseColor(resolve(tokens, surfaceName));
  const textRaw = parseColor(resolve(tokens, textName));
  if (!base || !surfaceRaw || !textRaw) return null;
  const surface = compositeOver(surfaceRaw, base);
  const text = compositeOver(textRaw, surface);
  return ratio(text, surface);
}

/**
 * The tokens as they look under a translucent overlay such as the lamp.
 * Blending is linear, so the overlay can go onto each colour and keep its alpha.
 */
export function underOverlay(tokens, overlay) {
  const top = parseColor(overlay);
  const seen = {};
  for (const name of Object.keys(tokens)) {
    const color = parseColor(resolve(tokens, name));
    if (!color) continue;
    const { r, g, b } = compositeOver(top, { ...color, a: 1 });
    seen[name] = `rgba(${r}, ${g}, ${b}, ${color.a})`;
  }
  return seen;
}

export const BODY_PAIRS = [
  ['--color-text-primary', '--color-background-primary'],
  ['--color-text-primary', '--color-background-secondary'],
  ['--color-text-primary', '--color-background-tertiary'],
  ['--color-text-secondary', '--color-background-primary'],
  ['--color-text-secondary', '--color-background-secondary'],
  ['--color-text-tertiary', '--color-background-primary'],
  ['--color-text-tertiary', '--color-background-secondary'],
];

export const STATUS_PAIRS = [
  ['--color-text-info', '--color-background-info'],
  ['--color-text-success', '--color-background-success'],
  ['--color-text-warning', '--color-background-warning'],
  ['--color-text-danger', '--color-background-danger'],
];
