/**
 * Accessibility preference management.
 *
 * Combat automation settings live in `utils/combat-settings.js`, which
 * the state layer can import without reaching into the UI layer.
 */

import { STORAGE_KEYS, VTT_EVENTS } from '../utils/constants.js';
import { LOOKS } from '../utils/ui-constants.js';
import { logger } from '../utils/logger.js';
import { themeSignal, lookSignal, storyPositionSignal, diceColorSignal } from '../state/ui-signals.js';

function _get(key, defaults) {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch { return { ...defaults }; }
}

function _set(key, settings) {
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch (e) { logger.warn('UI', `Failed to save settings to ${key}:`, e.message); }
}

const ACC_KEY = STORAGE_KEYS.ACCESSIBILITY;
const ACC_DEFAULTS = { reduced_motion: false, theme: 'auto', look: LOOKS.TABLE, single_key_shortcuts: true };
const ACC_CLASSES  = { reduced_motion: 'reduced-motion' };
const _applyStoryPosition = (value) => { storyPositionSignal.value = ['side', 'bottom'].includes(value) ? value : null; };
const _applyDiceColor = (value) => { diceColorSignal.value = /^#[0-9a-f]{6}$/i.test(value) ? value : null; };
const VALID_THEMES = ['auto', 'dark', 'light', 'high-contrast', 'nondescript'];

export const getAccessibilitySettings = () => _get(ACC_KEY, ACC_DEFAULTS);

function _applyTheme(theme) {
  if (theme === 'auto') {
    document.documentElement.removeAttribute('data-theme');
  } else if (VALID_THEMES.includes(theme)) {
    document.documentElement.setAttribute('data-theme', theme);
  }
  // Mirror onto the signal so reactive consumers (GlobalMenu label,
  // theme tooltip) re-render regardless of which surface set the theme.
  themeSignal.value = theme;
}

export function setAccessibilitySetting(key, value) {
  const s = getAccessibilitySettings();
  s[key] = value;
  _set(ACC_KEY, s);
  if (key === 'theme') _applyTheme(value);
  else if (key === 'look') lookSignal.value = value;
  else if (key === 'story_position') _applyStoryPosition(value);
  else if (key === 'dice_color') _applyDiceColor(value);
  else {
    const cls = ACC_CLASSES[key];
    if (cls) document.documentElement.classList.toggle(cls, value);
  }
  // Notify listeners (MapRenderer subscribes for stage colour rebuilds).
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.THEME_CHANGE, { detail: { key, value } }));
}

export function applyAccessibilitySettings() {
  const s = getAccessibilitySettings();
  // Legacy migration: the separate high-contrast checkbox is gone (the
  // theme select owns it); a stored flag promotes to the theme once.
  if ('high_contrast' in s) {
    if (s.high_contrast === true && (!s.theme || s.theme === 'auto')) s.theme = 'high-contrast';
    delete s.high_contrast;
    _set(ACC_KEY, s);
    document.documentElement.classList.remove('high-contrast');
  }
  _applyStoryPosition(s.story_position);
  _applyDiceColor(s.dice_color);
  Object.entries(s).forEach(([k, v]) => {
    if (k === 'theme') { _applyTheme(v); return; }
    if (k === 'look') { lookSignal.value = v; return; }
    const cls = ACC_CLASSES[k];
    if (cls) document.documentElement.classList.toggle(cls, v);
  });
}
