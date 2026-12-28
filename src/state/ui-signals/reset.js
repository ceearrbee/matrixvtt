import {
  companionCollapsedSignal, fullSheetOpenSignal, leftRailCollapsedSignal,
  mobilePaneChosenSignal, phoneDockExpandedSignal, notebookPageSignal, openDocsSignal,
} from './chrome.js';
import {
  oneShotMapModeSignal, activeMapToolSignal, gridCalibrationSignal, viewAsPlayerSignal,
  toolbarLabelsSignal, fogBrushSizeSignal,
} from './map-tools.js';
import { logCollapsedSignal, logOverrideToolSignal } from './log.js';

/** The map view state that must not follow a user into another room. */
export function resetMapViewSignals() {
  gridCalibrationSignal.value = null;
  viewAsPlayerSignal.value = false;
}

/** The phone pane pick, dock state and notebook page must not follow a user into another room. */
export function resetPhonePaneSignals() {
  mobilePaneChosenSignal.value = false;
  phoneDockExpandedSignal.value = false;
  notebookPageSignal.value = 'story';
}

/** Handout and page ids are positional, so an open paper must not follow a user into another room. */
export function resetOpenDocsSignal() {
  openDocsSignal.value = [];
}

/**
 * Reset ephemeral UI signals to default.
 */
export function resetUiSignals() {
  companionCollapsedSignal.value = false;
  fullSheetOpenSignal.value = false;
  leftRailCollapsedSignal.value = false;
  resetPhonePaneSignals();
  resetOpenDocsSignal();
  oneShotMapModeSignal.value = null;
  activeMapToolSignal.value = 'pointer';
  resetMapViewSignals();
  toolbarLabelsSignal.value = 'auto';
  fogBrushSizeSignal.value = 2;
  logCollapsedSignal.value = false;
  logOverrideToolSignal.value = null;
}
