/**
 * When the log gives way to a strip.
 *
 * The GM editing the map (walls, lights, pins, fog areas) wants the map
 * tall, so the log folds to a "Show log" strip for as long as that tool
 * is active. Pressing the button opens the log for the current tool
 * only; picking another tool starts the decision over.
 */

import {
  logCollapsedSignal, logOverrideToolSignal,
} from '../state/ui-signals.js';
import { toolGroupFor } from '../map/tool-groups.js';
import { TOOL_GROUPS } from '../utils/constants.js';
import { MARQUEE_MODES } from '../utils/ui-constants.js';

const FOG_REVEAL_TOOL = 'fog-reveal';
const FOG_HIDE_TOOL = 'fog-hide';

/**
 * The tool that decides the log's state. Armed fog areas are one-shot
 * modes, not map tools, so they stand in for the tool while armed.
 *
 * @param {string | null | undefined} mapTool
 * @param {{ kind?: string, mode?: string } | null | undefined} oneShot
 */
export function activeLogTool(mapTool, oneShot) {
  if (oneShot?.kind === 'area') {
    if (oneShot.mode === MARQUEE_MODES.REVEAL) return FOG_REVEAL_TOOL;
    if (oneShot.mode === MARQUEE_MODES.HIDE) return FOG_HIDE_TOOL;
  }
  return mapTool;
}

/**
 * @param {string | null | undefined} tool
 * @param {boolean} isGM
 * @param {boolean} userOverride
 */
export function shouldCollapseLog(tool, isGM, userOverride) {
  if (!isGM || userOverride || !tool) return false;
  return tool === FOG_REVEAL_TOOL
    || tool === FOG_HIDE_TOOL
    || toolGroupFor(tool) === TOOL_GROUPS.GM;
}

/**
 * Recompute the collapse state after the tool or the viewer changed.
 *
 * @param {string | null | undefined} tool
 * @param {boolean} isGM
 */
export function syncLogCollapse(tool, isGM) {
  if (logOverrideToolSignal.value !== null && logOverrideToolSignal.value !== tool) {
    logOverrideToolSignal.value = null;
  }
  logCollapsedSignal.value = shouldCollapseLog(tool, isGM, logOverrideToolSignal.value === tool);
}

/**
 * The "Show log" press: open the log until the tool changes.
 *
 * @param {string | null | undefined} tool
 */
export function showLog(tool) {
  logOverrideToolSignal.value = tool ?? null;
  logCollapsedSignal.value = false;
}

/**
 * Entries logged since the log folded. The log is newest-first, so they are
 * the ones in front of `anchor`, the entry that was newest at fold time.
 * Older entries loaded behind it do not count.
 *
 * @param {Array<Record<string, any>>} activityLog
 * @param {Record<string, any> | null} anchor
 */
export function unreadSince(activityLog, anchor) {
  if (!anchor) return activityLog.length;
  const at = activityLog.indexOf(anchor);
  return at === -1 ? activityLog.length : at;
}

/**
 * Focus follows the log into the strip only when it was in the log;
 * a GM typing on the map keeps the keyboard.
 *
 * @param {boolean} wasCollapsed
 * @param {boolean} collapsed
 * @param {boolean} focusWasInside
 */
export function shouldFocusStrip(wasCollapsed, collapsed, focusWasInside) {
  return !wasCollapsed && collapsed && focusWasInside;
}
