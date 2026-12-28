/**
 * Phase hydration + auto-switch for the table phase (tablePhaseSignal).
 *
 * Lifecycle:
 *   - boot (user + room id known) → `hydratePhase(userId, roomId)`
 *     restores the stored phase.
 *   - boot (post-hydrate) → `bindPhaseToInitiative(userId, roomId)`
 *     wires an effect that watches `initiativeSignal.active` and
 *     auto-switches into Combat phase unless the user has manually
 *     overridden.
 */

import { effect } from '@preact/signals';
import { toast as sonnerToast } from 'sonner';
import {
  tablePhaseSignal,
  phaseManuallyOverriddenSignal,
  activeTabSignal,
  tabManuallyChosenSignal,
  openIconRailDrawerSignal,
  drawerManuallyChosenSignal,
} from '../state/ui-signals.js';
import { initiativeSignal } from '../state/signals.js';
import { defaultTabFor, defaultDrawerFor } from './mode-registry.js';
import { readUserScoped, writeUserScoped } from '../utils/user-storage.js';
import { STORAGE_KEYS, UI_MODES } from '../utils/constants.js';

export {
  hydrateFocusMode,
  setFocusMode,
  hydrateSheetPanelWidth,
  hydrateLayoutMode,
  setLayoutMode,
  hydrateIconRailDrawer,
  persistIconRailDrawer,
} from './ui-mode-prefs.js';

function baseKey(roomId) {
  return `${STORAGE_KEYS.UI_MODE}:${roomId}`;
}

function scopedKey(roomId, userId) {
  return `${baseKey(roomId)}::${userId}`;
}

/**
 * Hydrate the table phase from storage, migrating the legacy single
 * `uiMode` value: combat → phase combat; anything else, including the
 * retired gm-prep, → phase narrative. Sweeps the legacy key afterwards
 * so the migration runs once.
 */
export function hydratePhase(userId, roomId) {
  /** @type {'narrative' | 'combat'} */
  let phase = UI_MODES.NARRATIVE;
  try {
    if (readUserScoped(baseKey(roomId), userId) === UI_MODES.COMBAT) phase = UI_MODES.COMBAT;
  } catch { /* storage blocked - defaults */ }
  tablePhaseSignal.value = phase;

  // One-shot sweep of the retired `vtt:calmer-view` toggle.
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k === 'vtt:calmer-view' || k?.startsWith('vtt:calmer-view::')) {
        localStorage.removeItem(k);
      }
    }
  } catch { /* ETP-blocked storage; ignore */ }

  // One-shot migration: drop the legacy single-mode key.
  try {
    const scoped = userId ? scopedKey(roomId, userId) : baseKey(roomId);
    localStorage.removeItem(scoped);
    localStorage.removeItem(baseKey(roomId));
  } catch { /* ignore */ }
}

export function setPhase(userId, roomId, phase, opts = {}) {
  if (phase !== UI_MODES.COMBAT && phase !== UI_MODES.NARRATIVE) return;
  const manual = opts.manual !== false;
  tablePhaseSignal.value = phase;
  if (manual) phaseManuallyOverriddenSignal.value = true;
  if (!userId || !roomId) return;
  try { writeUserScoped(baseKey(roomId), userId, phase); } catch { /* ignore */ }
}

let _phaseDispose = null;
let _priorPhase = null;

/**
 * Watch initiative: an active order puts the table in Combat (unless the
 * user manually overrode the phase this session); ending the order reverts
 * to the pre-combat phase. First synchronous firing is skipped.
 *
 * Shows an Undo toast on auto-switch so the user can revert without the
 * combat layout if they prefer.
 */
const isTableMounted = () => typeof document !== 'undefined' && !!document.querySelector('[data-shell="table"]');

export function bindPhaseToInitiative(userId, roomId) {
  unbindPhaseFromInitiative();
  let lastActive = null;
  _phaseDispose = effect(() => {
    const active = !!(initiativeSignal.value && initiativeSignal.value.active);
    if (lastActive === null) { lastActive = active; return; }
    if (active === lastActive) return;
    lastActive = active;
    if (active) {
      if (isTableMounted()) return;
      if (phaseManuallyOverriddenSignal.value) return;
      if (tablePhaseSignal.value === UI_MODES.COMBAT) return; // already in combat
      _priorPhase = tablePhaseSignal.value;
      setPhase(userId, roomId, UI_MODES.COMBAT, { manual: false });
      sonnerToast('Combat started - switched to Combat phase.', {
        id: 'ui-phase-auto-combat',
        duration: 6000,
        action: {
          label: 'Undo',
          onClick: () => setPhase(userId, roomId, _priorPhase ?? UI_MODES.NARRATIVE, { manual: true }),
        },
      });
    } else {
      if (!isTableMounted() && (!phaseManuallyOverriddenSignal.value || tablePhaseSignal.value === UI_MODES.COMBAT)) {
        setPhase(userId, roomId, _priorPhase ?? UI_MODES.NARRATIVE, { manual: false });
      }
      _priorPhase = null;
    }
  });
}

export function unbindPhaseFromInitiative() {
  if (typeof _phaseDispose === 'function') _phaseDispose();
  _phaseDispose = null;
  _priorPhase = null;
}


/**
 * Watch `tablePhaseSignal` and retarget `activeTabSignal` to the phase's
 * default tab whenever the user hasn't manually picked one this
 * session. The first synchronous firing is skipped so binding doesn't
 * stomp the hydrated tab.
 */
let _tabDispose = null;

export function bindAutoTabToMode(ui) {
  unbindAutoTabFromMode();
  let first = true;
  _tabDispose = effect(() => {
    const phase = tablePhaseSignal.value;
    if (first) { first = false; return; }
    if (tabManuallyChosenSignal.value) return;
    const next = defaultTabFor(phase);
    if (next && activeTabSignal.value !== next) {
      activeTabSignal.value = next;
      ui._currentTab = next;
    }
  });
}

export function unbindAutoTabFromMode() {
  if (typeof _tabDispose === 'function') _tabDispose();
  _tabDispose = null;
}

/**
 * Reset the session-scoped "user manually picked a tab" flag. Test-only
 * helper - production never wants to clear this mid-session.
 */
export function resetTabManuallyChosen() {
  tabManuallyChosenSignal.value = false;
}


/**
 * Watch `tablePhaseSignal` and retarget `openIconRailDrawerSignal` to the
 * phase's default drawer when the user hasn't manually picked. First
 * synchronous firing skipped so binding doesn't stomp the hydrated
 * drawer.
 */
let _drawerDispose = null;

export function bindAutoDrawerToMode() {
  unbindAutoDrawerFromMode();
  let first = true;
  _drawerDispose = effect(() => {
    const phase = tablePhaseSignal.value;
    if (first) { first = false; return; }
    if (drawerManuallyChosenSignal.value) return;
    const next = defaultDrawerFor(phase);
    if (openIconRailDrawerSignal.value !== next) {
      openIconRailDrawerSignal.value = next;
    }
  });
}

export function unbindAutoDrawerFromMode() {
  if (typeof _drawerDispose === 'function') _drawerDispose();
  _drawerDispose = null;
}
