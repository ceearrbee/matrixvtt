import {
  companionCollapsedSignal, leftRailCollapsedSignal,
  mobilePaneChosenSignal, phoneDockExpandedSignal,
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

/** The phone pane pick and dock state must not follow a user into another room. */
export function resetPhonePaneSignals() {
  mobilePaneChosenSignal.value = false;
  phoneDockExpandedSignal.value = false;
}

/**
 * Reset ephemeral UI signals to default.
 */
export function resetUiSignals() {
  companionCollapsedSignal.value = false;
  leftRailCollapsedSignal.value = false;
  resetPhonePaneSignals();
  oneShotMapModeSignal.value = null;
  activeMapToolSignal.value = 'pointer';
  resetMapViewSignals();
  toolbarLabelsSignal.value = 'auto';
  fogBrushSizeSignal.value = 2;
  logCollapsedSignal.value = false;
  logOverrideToolSignal.value = null;
}
