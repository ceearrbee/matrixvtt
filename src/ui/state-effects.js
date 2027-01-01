/**
 * Signal-driven side-effect registrations.
 *
 * Replaces the old `StateManager.notifyUpdate → globalBus →
 * window 'vtt:update' → handleUpdate` chain. Each effect reads a
 * domain signal; when that signal changes, the corresponding
 * controller-level side effect runs. A `primed` flag skips the
 * first auto-invocation so init-time signal reads don't replay
 * side effects before the app has rendered.
 *
 * Returns a `dispose()` callback that tears down every effect.
 */

import { effect } from '@preact/signals';
import { logger } from '../utils/logger.js';
import { setTurnFlag } from './notify/tab-signal.js';
import { announceMyTurn } from './notify/announce-turn.js';
import { watchKnocks } from './notify/knock-notice.js';
import { watchMoves } from './notify/announce-moves.js';
import { watchChanges } from './notify/announce-changes.js';
import { esc } from '../utils/domHelpers.js';
import {
  settingsSignal, initiativeSignal, charactersSignal, activeMapIdSignal, roomMapIdSignal,
} from '../state/signals.js';
import { selectedTokenIdsSignal, latestActionSignal, asksSignal } from '../state/ui-signals.js';
import { isCombatEntryVisible } from './combat/combat-visibility.js';
import { LOG_KINDS, ACTION_TYPES } from '../utils/constants.js';
import { buildVttAction } from '../chat/vtt-action.js';

/**
 * Token selection is per-map, but it lived in a signal nobody reset, so
 * a marquee selection followed the GM onto the next map: "10 selected",
 * a bulk action bar, and not one of them on screen.
 */
function _clearSelectionOnMapChange() {
  let lastMapId = activeMapIdSignal.peek();
  return effect(() => {
    const mapId = activeMapIdSignal.value;
    if (mapId === lastMapId) return;
    lastMapId = mapId;
    if (selectedTokenIdsSignal.peek().size > 0) selectedTokenIdsSignal.value = new Set();
  });
}

/** An ask names a pin on the map players are on, so it ends with that map. */
function _clearAsksOnMapChange() {
  return effect(() => {
    roomMapIdSignal.value;
    asksSignal.value = [];
  });
}

export function registerStateEffects(ui) {
  const disposers = [
    _settingsEffect(ui),
    _charactersEffect(ui),
    _initiativeEffect(ui),
    _clearSelectionOnMapChange(),
    _clearAsksOnMapChange(),
    watchKnocks(ui),
    watchMoves(ui),
    watchChanges(ui),
  ];
  return () => disposers.forEach((d) => d());
}

function _settingsEffect(ui) {
  let primed = false;
  return effect(() => {
    settingsSignal.value;
    if (!primed) { primed = true; return; }
    try {
      ui._syncDisplayName();
      // Surface once per session: the loaded room references a ruleset
      // slug that no longer exists in the built-in registry.
      const slug = ui.state.settings?._system_missing;
      if (slug && !ui._missingRulesetToasted) {
        ui._missingRulesetToasted = true;
        ui._toast?.(
          `Ruleset "${slug}" is no longer built in. Open Settings to pick a new system or import a ruleset file.`,
          'error',
        );
      }
    } catch (err) {
      logger.error('UI', 'settings effect failed', err);
    }
  });
}

function _charactersEffect(ui) {
  let primed = false;
  return effect(() => {
    charactersSignal.value;
    if (!primed) { primed = true; return; }
    try {
      ui._syncDisplayName();
    } catch (err) {
      logger.error('UI', 'characters effect failed', err);
    }
  });
}

function _initiativeEffect(ui) {
  let primed = false;
  // A redelivered event or a re-sort keeps the same combatant current;
  // only a different current entry, round or active flag is a new turn.
  let prev = { active: null, round: -1, currentId: null };
  let wasMyTurn = false;
  return effect(() => {
    initiativeSignal.value;
    if (!primed) { primed = true; return; }
    try {
      if (ui.state.loaded && !ui.state.refreshing) {
        const init = ui.state.initiative;
        const currentId = init.order[init.current_index]?.id ?? null;
        const turnChanged = init.active !== prev.active
          || init.round !== prev.round
          || currentId !== prev.currentId;
        if (init.active && init.order.length > 0) {
          if (turnChanged) {
            // The last result belongs to the turn that just ended, whether or
            // not this viewer sees the next combatant (no turn row is logged then).
            latestActionSignal.value = null;
            const cur = init.order[init.current_index];
            const isGM = typeof ui.state.isGM === 'function' ? ui.state.isGM() : false;
            const canSeeCur = isCombatEntryVisible(ui.state, cur, isGM);
            if (canSeeCur) {
              // The turn payload makes this row a turn header. The log drops
              // it when the room echoes the announcement for the same turn.
              ui._log(LOG_KINDS.COMBAT, `Round ${init.round} - <b>${esc(cur?.name || '?')}</b>'s turn`, {
                action: buildVttAction(ACTION_TYPES.TURN, { round: init.round, turn_token_id: cur?.token_id }),
              });
              ui._announce(`Round ${init.round}. ${cur?.name || '?'}'s turn.`);
            }
            ui._startTurnTimer();
            if (canSeeCur && cur?.token_id) ui.mapRenderer?.panToToken(cur.token_id, { onlyIfHidden: true });
            const mine = !!ui._isMyCombatTurn?.();
            setTurnFlag(mine);
            if (mine && !wasMyTurn) announceMyTurn(ui, cur?.name);
            wasMyTurn = mine;
          }
          ui.mapRenderer?.scheduleCombatFrame();
        } else if (!init.active && prev.active) {
          ui._stopTurnTimer();
          ui.mapRenderer?.cancelCombatFrame();
          setTurnFlag(false);
          wasMyTurn = false;
        }
        prev = { active: init.active, round: init.round, currentId };
      }
      // No auto-switch to the combat tab on turn transition: yanking the
      // active tab away from whatever the user is reading is the same
      // side-effect-in-helper pattern removed from `ui._log`.
    } catch (err) {
      logger.error('UI', 'initiative effect failed', err);
    }
  });
}
