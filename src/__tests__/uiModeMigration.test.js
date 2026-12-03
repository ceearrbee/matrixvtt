import { describe, it, expect, beforeEach } from 'vitest';
import { UI_MODES, STORAGE_KEYS } from '../utils/constants.js';
import { tablePhaseSignal } from '../state/ui-signals.js';
import { hydratePhase } from '../ui/ui-mode.js';
import { writeUserScoped, readUserScoped } from '../utils/user-storage.js';

const ROOM = '!r:s', USER = '@u:s';
const LEGACY_KEY = STORAGE_KEYS.UI_MODE; // 'vtt:ui-mode'

beforeEach(() => {
  localStorage.clear();
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
});

describe('hydratePhase - legacy uiMode migration', () => {
  it("legacy 'combat' → phase combat", () => {
    writeUserScoped(`${LEGACY_KEY}:${ROOM}`, USER, 'combat');
    hydratePhase(USER, ROOM);
    expect(tablePhaseSignal.value).toBe('combat');
  });
  it("retired 'gm-prep' → phase narrative", () => {
    writeUserScoped(`${LEGACY_KEY}:${ROOM}`, USER, 'gm-prep');
    hydratePhase(USER, ROOM);
    expect(tablePhaseSignal.value).toBe('narrative');
  });
  it('sweeps the legacy key after migrating', () => {
    writeUserScoped(`${LEGACY_KEY}:${ROOM}`, USER, 'combat');
    hydratePhase(USER, ROOM);
    expect(readUserScoped(`${LEGACY_KEY}:${ROOM}`, USER)).toBeFalsy();
  });
});
