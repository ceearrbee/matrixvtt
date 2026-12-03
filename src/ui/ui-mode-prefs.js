import {
  openIconRailDrawerSignal,
  layoutModeSignal,
  sheetPanelWidthSignal,
  focusModeSignal,
} from '../state/ui-signals.js';
import { readSheetPanelWidth } from '../utils/sheet-panel-size.js';
import { readUserScoped, writeUserScoped } from '../utils/user-storage.js';
import {
  STORAGE_KEYS,
  STORAGE_KEY_PREFIXES,
  ICON_RAIL_DRAWERS,
  LAYOUT_MODES,
  isLayoutMode,
} from '../utils/constants.js';

const DRAWER_VALUES = /** @type {Set<string>} */ (new Set(Object.values(ICON_RAIL_DRAWERS)));
/** @returns {v is 'scenes' | 'journal' | 'menu'} */
function isDrawerKey(v) { return typeof v === 'string' && DRAWER_VALUES.has(v); }
function drawerBaseKey(roomId) { return `${STORAGE_KEY_PREFIXES.ICON_RAIL_DRAWER}${roomId}`; }
function focusBaseKey(roomId) { return `${STORAGE_KEY_PREFIXES.FOCUS_MODE}${roomId}`; }

export function hydrateFocusMode(userId, roomId) {
  try {
    focusModeSignal.value = readUserScoped(focusBaseKey(roomId), userId) === '1';
  } catch { focusModeSignal.value = false; }
}

export function setFocusMode(userId, roomId, on) {
  focusModeSignal.value = !!on;
  try { writeUserScoped(focusBaseKey(roomId), userId, on ? '1' : '0'); }
  catch { /* storage blocked - the signal still moved */ }
}

export function hydrateSheetPanelWidth(userId, roomId) {
  sheetPanelWidthSignal.value = readSheetPanelWidth(userId, roomId);
}

export function hydrateLayoutMode(userId) {
  /** @type {'text' | 'icon'} */
  let mode = LAYOUT_MODES.TEXT;
  try {
    const raw = readUserScoped(STORAGE_KEYS.LAYOUT_MODE, userId);
    if (isLayoutMode(raw)) mode = raw;
  } catch { /* storage blocked - default */ }
  layoutModeSignal.value = mode;
}

export function setLayoutMode(userId, mode) {
  if (!isLayoutMode(mode)) return;
  layoutModeSignal.value = mode;
  if (!userId) return;
  try { writeUserScoped(STORAGE_KEYS.LAYOUT_MODE, userId, mode); } catch { /* ignore */ }
}

export function hydrateIconRailDrawer(userId, roomId) {
  try {
    const raw = readUserScoped(drawerBaseKey(roomId), userId);
    openIconRailDrawerSignal.value = isDrawerKey(raw) ? raw : null;
  } catch {
    openIconRailDrawerSignal.value = null;
  }
}

export function persistIconRailDrawer(userId, roomId, value) {
  if (!userId || !roomId) return;
  try {
    writeUserScoped(drawerBaseKey(roomId), userId, value == null ? '' : value);
  } catch {
    // localStorage blocked - signal is still the source of truth in-session.
  }
}
