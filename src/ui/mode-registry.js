/**
 * The UI phase model.
 *
 * PHASE: the table's fiction state, narrative | combat. Combat is
 * an additive layer - it shows the initiative strip and auto-selects the
 * Combat tab in the right companion, but never hides the always-present
 * map+chat. Phase also drives log dominance.
 *
 * The right rail itself is the always-present `RightCompanion` (one tab set
 * for every phase) - the phase does not swap the rail, it only steers its
 * default tab (`defaultTab`) and the mobile tab label (`labelFor`).
 * `defaultDrawer` likewise steers the left index.
 *
 * `fog.js` (map layer) deliberately does NOT import this module - it needs
 * only the phase for its alpha and importing here would pull the panels
 * into the canvas chunk. See the design doc.
 */
import { TABS, UI_MODES, ICON_RAIL_DRAWERS } from '../utils/constants.js';
import { RightCompanion } from './RightCompanion.jsx';
import { SheetIcon, CombatIcon } from './icons/index.jsx';

const PHASE = {
  [UI_MODES.NARRATIVE]: {
    rail: RightCompanion, label: 'Sheet', Icon: SheetIcon,
    initStrip: false, logNarrative: true,
    defaultTab: TABS.SHEET, defaultDrawer: ICON_RAIL_DRAWERS.JOURNAL,
  },
  [UI_MODES.COMBAT]: {
    rail: RightCompanion, label: 'Combat', Icon: CombatIcon,
    initStrip: true, logNarrative: false,
    defaultTab: TABS.COMBAT, defaultDrawer: null,
  },
};

Object.values(PHASE).forEach(Object.freeze);
Object.freeze(PHASE);

/** Phase entry, by phase only. */
export function phaseEntry(phase) {
  return PHASE[phase] ?? PHASE[UI_MODES.NARRATIVE];
}

export function railFor(phase) {
  return phaseEntry(phase).rail;
}
export function labelFor(phase) {
  const e = phaseEntry(phase);
  return { label: e.label, Icon: e.Icon };
}
export function defaultTabFor(phase) {
  return phaseEntry(phase).defaultTab;
}
export function defaultDrawerFor(phase) {
  return phaseEntry(phase).defaultDrawer;
}

/** Intrinsic, phase-only. */
export function initStripIn(phase)  { return phaseEntry(phase).initStrip; }
export function isNarrativeLog(phase) { return phaseEntry(phase).logNarrative; }
