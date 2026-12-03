/**
 * Whether the map toolbar shows text next to its icons. Touch screens
 * and wide screens get labels by default; a per-user setting overrides
 * the default either way.
 */

import { toolbarLabelsSignal } from '../state/ui-signals.js';
import { readUserScoped, writeUserScoped } from '../utils/user-storage.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { TOOLBAR_LABELS } from '../utils/ui-constants.js';
import { useMediaQuery } from './hooks/use-media-query.js';

const VALUES = new Set(/** @type {string[]} */ (Object.values(TOOLBAR_LABELS)));

export function toolbarLabelsShown(mode, { coarse, wide }) {
  if (mode === TOOLBAR_LABELS.ON) return true;
  if (mode === TOOLBAR_LABELS.OFF) return false;
  return coarse || wide;
}

export function readToolbarLabels(userId) {
  try {
    const raw = readUserScoped(STORAGE_KEYS.TOOLBAR_LABELS, userId);
    return VALUES.has(raw) ? raw : TOOLBAR_LABELS.AUTO;
  } catch { return TOOLBAR_LABELS.AUTO; }
}

export function hydrateToolbarLabels(userId) {
  toolbarLabelsSignal.value = readToolbarLabels(userId);
}

export function setToolbarLabels(userId, mode) {
  if (!VALUES.has(mode)) return;
  toolbarLabelsSignal.value = mode;
  try { writeUserScoped(STORAGE_KEYS.TOOLBAR_LABELS, userId, mode); }
  catch { /* storage blocked: the signal still moved */ }
}

export function useToolbarLabels() {
  const coarse = useMediaQuery('(pointer: coarse)');
  const wide = useMediaQuery('(min-width: 1024px)');
  return toolbarLabelsShown(toolbarLabelsSignal.value, { coarse, wide });
}
