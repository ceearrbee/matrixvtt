/**
 * ui-constants - pure data constants shared by UI + render code.
 * No runtime dependencies; safe to import anywhere.
 */

export const HP_COLORS = Object.freeze({
  GOOD:   '#1D9E75',
  WARN:   '#EF9F27',
  DANGER: '#E24B4A',
});

export const DEFAULT_PING_COLOR = '#ff4444';

// Modal widths use `min(vw, px)` so dialogs make use of a widescreen
// desktop without overflowing a narrow window; phones force full-screen
// via the ≤768px media query regardless.
export const MODAL_WIDTHS = Object.freeze({
  LARGE:  'min(94vw, 940px)',
  MEDIUM: 'min(92vw, 680px)',
  SMALL:  'min(90vw, 460px)',
});

export const FOG_MODES = Object.freeze({
  VISIBLE: 'visible',
  HIDDEN:  'hidden',
});

// Map tool ids for the fog brush, which paints cells revealed or hidden.
export const FOG_BRUSH_TOOLS = Object.freeze({
  REVEAL: 'fog-brush-reveal',
  HIDE:   'fog-brush-hide',
});

// How a new map's fog starts: covering the whole map, or lifted.
export const FOG_START = Object.freeze({
  HIDDEN:   'hidden',
  REVEALED: 'revealed',
});

// Token + map-action palette. Kept distinct from HP_COLORS because these are
// static presets (default aura, side-tag defaults, area-select strokes) -
// not derived from theme CSS variables.
export const TOKEN_COLORS = Object.freeze({
  AURA_DEFAULT: '#4a9eff',
  PC_DEFAULT:   '#185FA5',
  NPC_DEFAULT:  '#993C1D',
  AREA_REVEAL:  '#4a9eff',
  AREA_HIDE:    '#ff6b6b',
  AREA_SELECT:  '#5BB8E8',
  BODY_FALLBACK: '#666666',
  PIN_DEFAULT:  '#e6c84a',
});

// Canvas defaults for strokes, labels, outlines and lights. The theme
// colours in map/theme-colors.js fall back to these as well.
export const MAP_COLORS = Object.freeze({
  DRAW_DEFAULT: '#ff4444',
  INK: '#ffffff',
  OUTLINE: '#000000',
  MAP_FLOOR: '#1a2035',
  MEASURE_LINE: '#f7c948',
  LIGHT_DEFAULT: '#ffe8a8',
  LOOT_TOKEN: '#a98b5d',
  DOOR: '#c08a4c',
  DOOR_EDGE: '#2a1c12',
});

// The pens of the Table look's tray. They match the counters in its picture.
export const DRAW_COLORS = Object.freeze({
  RED: MAP_COLORS.DRAW_DEFAULT,
  BLUE: '#2f74d0',
  GREEN: '#2f9e63',
  YELLOW: '#f0bd32',
  BLACK: '#24262a',
  WHITE: '#ffffff',
});

// Whether the map toolbar shows text next to its icons. Auto decides by
// touch and screen width.
export const TOOLBAR_LABELS = Object.freeze({
  AUTO: 'auto',
  ON:   'on',
  OFF:  'off',
});

// Which shell App renders. Stored with the accessibility settings.
export const LOOKS = Object.freeze({
  CLASSIC: 'classic',
  TABLE:   'table',
});

// What a swept marquee rectangle does when it is released.
export const MARQUEE_MODES = Object.freeze({
  REVEAL: 'reveal',
  HIDE:   'hide',
  SELECT: 'select',
  CALIBRATE: 'calibrate',
});

// Swatch palette for the TokenFormModal color picker. First two slots
// share the named PC / NPC defaults so a swatch click matches what the
// panel-side createToken path produces with no explicit color.
export const TOKEN_SWATCHES = [
  TOKEN_COLORS.PC_DEFAULT,  '#534AB7', '#0F6E56', '#3B6D11',
  TOKEN_COLORS.NPC_DEFAULT, '#791F1F', '#C77700', '#1565C0',
  '#0F6E56', '#7A2E12', '#5A1010', TOKEN_COLORS.BODY_FALLBACK,
];
