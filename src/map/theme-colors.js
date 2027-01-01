/**
 * Read CSS-variable theme values into a flat
 * object the Konva layers can use without re-running `getComputedStyle`
 * each frame.
 */

import { HP_COLORS, TOKEN_COLORS, MAP_COLORS } from '../utils/ui-constants.js';
import { hpZoneForRatio } from '../utils/format.js';

export const TOKEN_LABEL_FONT = "'Work Sans', sans-serif";

/** The address in a CSS `url(...)`, or nothing for `none`. */
function pictureUrl(value) {
  return value.match(/^url\(["']?([^"')]+)["']?\)$/)?.[1] ?? '';
}

/** @param {Element} [el]  the map element, which a shell may give its own palette */
export function readThemeColors(el = document.documentElement) {
  const style = getComputedStyle(el);
  const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
  return {
    mapFloor: read('--color-map-floor', MAP_COLORS.MAP_FLOOR),
    gridLine: read('--color-grid-line', 'rgba(255, 255, 255, 0.08)'),
    gridHalo: read('--color-grid-halo', 'rgba(0, 0, 0, 0.45)'),
    hpGood: read('--color-text-success', HP_COLORS.GOOD),
    hpWarn: read('--color-text-warning', HP_COLORS.WARN),
    hpDanger: read('--color-text-danger', HP_COLORS.DANGER),
    selected: read('--color-focus', TOKEN_COLORS.AREA_SELECT),
    turn: read('--color-text-warning', HP_COLORS.WARN),
    badgeBg: read('--color-background-primary', '#1a1a2e'),
    badgeText: read('--color-text-warning', HP_COLORS.WARN),
    labelFont: read('--font-headline', TOKEN_LABEL_FONT),
    textInverse: read('--color-text-inverse', MAP_COLORS.INK),
    // Player fog hides what is under it, so a look may only set a solid colour.
    fog: read('--color-map-fog', 'rgba(0, 0, 0, 1)'),
    edgeBorder: read('--color-map-edge-border', ''),
    // The paper of a map sheet. Only a look that lays maps on a table has one.
    mapSheet: read('--table-map-sheet', '').match(/^#[0-9a-f]{6}$/i)?.[0] ?? '',
    creaseLight: read('--color-map-crease-light', ''),
    creaseDark: read('--color-map-crease-dark', ''),
    // Unset in Classic, which keeps flat tokens and the plain measure line.
    tokenRim: read('--color-map-token-rim', ''),
    tokenImage: pictureUrl(read('--table-token-image', '')),
    rulerBg: read('--color-ruler-bg', ''),
    rulerBorder: read('--color-ruler-border', ''),
    rulerText: read('--color-ruler-text', ''),
    labelOutline: read('--color-map-label-outline', ''),
    // Speech-bubble palette. Kept distinct from `textInverse` so themes
    // that style chat surfaces differently (e.g. high-contrast) don't
    // tie the bubble to the inverse-text colour by accident.
    bubbleBg: read('--color-background-secondary', 'rgba(0, 0, 0, 0.78)'),
    bubbleBorder: read('--color-border-primary', 'rgba(255, 255, 255, 0.5)'),
    bubbleText: read('--color-text-primary', '#ffffff'),
    // Nondescript weights map labels up for legibility on its lighter
    // palette; other themes leave this unset (normal).
    tokenLabelWeight: read('--map-token-label-weight', 'normal'),
  };
}

export function hpColorForRatio(ratio, palette) {
  const zone = hpZoneForRatio(ratio);
  if (zone === 'healthy') return palette.hpGood || HP_COLORS.GOOD;
  if (zone === 'wounded') return palette.hpWarn || HP_COLORS.WARN;
  return palette.hpDanger || HP_COLORS.DANGER;
}
