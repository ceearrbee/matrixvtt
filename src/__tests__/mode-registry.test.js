import { describe, it, expect } from 'vitest';
import { TABS, UI_MODES, ICON_RAIL_DRAWERS } from '../utils/constants.js';
import {
  phaseEntry, railFor, labelFor, defaultTabFor, defaultDrawerFor,
  initStripIn, isNarrativeLog,
} from '../ui/mode-registry.js';
import { RightCompanion } from '../ui/RightCompanion.jsx';
import { SheetIcon, CombatIcon } from '../ui/icons/index.jsx';

describe('mode-registry - intrinsic flags follow PHASE only', () => {
  it('narrative: no strip, narrative log', () => {
    expect(initStripIn(UI_MODES.NARRATIVE)).toBe(false);
    expect(isNarrativeLog(UI_MODES.NARRATIVE)).toBe(true);
  });
  it('combat: strip on, not narrative log', () => {
    expect(initStripIn(UI_MODES.COMBAT)).toBe(true);
    expect(isNarrativeLog(UI_MODES.COMBAT)).toBe(false);
  });
  it('unknown phase falls back to narrative', () => {
    expect(phaseEntry('bogus')).toBe(phaseEntry(UI_MODES.NARRATIVE));
  });
});

describe('mode-registry - right rail is the unified companion', () => {
  it('every phase resolves to RightCompanion', () => {
    expect(railFor(UI_MODES.NARRATIVE)).toBe(RightCompanion);
    expect(railFor(UI_MODES.COMBAT)).toBe(RightCompanion);
  });
});

describe('mode-registry - label / default tab / drawer', () => {
  it('label follows the phase (drives the mobile tab)', () => {
    expect(labelFor(UI_MODES.COMBAT)).toEqual({ label: 'Combat', Icon: CombatIcon });
    expect(labelFor(UI_MODES.NARRATIVE)).toEqual({ label: 'Sheet', Icon: SheetIcon });
  });
  it('defaults: narrative → SHEET/JOURNAL, combat → COMBAT tab', () => {
    expect(defaultTabFor(UI_MODES.NARRATIVE)).toBe(TABS.SHEET);
    expect(defaultDrawerFor(UI_MODES.NARRATIVE)).toBe(ICON_RAIL_DRAWERS.JOURNAL);
    expect(defaultTabFor(UI_MODES.COMBAT)).toBe(TABS.COMBAT);
  });
});
