/**
 * Preact hook for global hotkeys.
 */

import { useEffect } from 'preact/hooks';
import { tinykeys } from 'tinykeys';
import { showKeyboardHelp } from './keyboard-help.js';
import { showCommandPalette } from './command-palette.js';
import { cycleTokenId, announceTokenSelection } from '../map/token-cycle.js';
import { setFocusMode } from './ui-mode.js';
import { focusModeSignal } from '../state/ui-signals.js';
import { tableLookOn } from './look.js';
import { closeOpenDrawer } from './close-drawer.js';
import { isTypingTarget } from './is-typing-target.js';
import { getAccessibilitySettings } from './settings-helpers.js';
import { cancelOneShotMapMode } from '../map/one-shot-mode.js';
import { syncActiveMapTool } from '../map/tool-groups.js';

const TOOL_MAP = {
  v: 'pointer', p: 'pencil', l: 'line', r: 'rect', c: 'circle',
  k: 'template-cone', m: 'measure', e: 'erase', w: 'wall', t: 'template-circle',
  o: 'light', i: 'pin', j: 'connect', b: 'template-line', s: 'template-square',
};

const GM_ONLY_TOOLS = new Set(['wall', 'light', 'pin', 'connect']);
const DRAW_TOOLS = new Set([
  'pencil', 'line', 'rect', 'circle', 'template-circle', 'template-cone', 'template-line', 'template-square',
]);

function _typingInForm() {
  return isTypingTarget(document.activeElement);
}

function _singleKeysOn() {
  return getAccessibilitySettings().single_key_shortcuts !== false;
}

export function useKeyboardShortcuts(ui) {
  useEffect(() => {
    // Always-active shortcuts
    const alwaysActive = {
      // Not guarded: the chat composer is a textarea and holds the
      // shell's resting focus, so a guarded palette key is a palette
      // nobody can open.
      '$mod+KeyK': (e) => { e.preventDefault(); showCommandPalette(ui); },
      '$mod+Shift+KeyD': (e) => {
        if (ui.state?.isGM?.() !== true) return;
        e.preventDefault();
        ui.toggleDebugMode();
      },
      '$mod+KeyZ':       (e) => { if (!_typingInForm() && ui.undoDrawing()) e.preventDefault(); },
      '$mod+Shift+KeyZ': (e) => { if (!_typingInForm() && ui.redoDrawing()) e.preventDefault(); },
      '$mod+KeyY':       (e) => { if (!_typingInForm() && ui.redoDrawing()) e.preventDefault(); },
    };

    // Tool shortcuts: guarded by focus check
    const guarded = (handler) => (e) => {
      if (_typingInForm()) return;
      handler(e);
    };
    const singleKey = (handler) => guarded((e) => {
      if (_singleKeysOn()) handler(e);
    });

    const toolBinding = (letter) => singleKey(() => {
      const tool = TOOL_MAP[letter];
      if (GM_ONLY_TOOLS.has(tool) && !ui.state?.isGM?.()) return;
      if (DRAW_TOOLS.has(tool) && ui.state?.canDraw?.() === false) return;
      if (!ui.mapRenderer) return;
      syncActiveMapTool(tool);
      ui.mapRenderer.setTool?.(tool);
    });

    const toolShortcuts = Object.fromEntries(
      Object.keys(TOOL_MAP).map((k) => [`Key${k.toUpperCase()}`, toolBinding(k)]),
    );

    toolShortcuts.KeyG = singleKey(() => ui.pingLocation?.());
    // N / Shift+N: cycle token selection on the active map so keyboard
    // users can acquire a token without the pointer (then M to move).
    const cycleSelection = (dir) => singleKey(() => {
      const mr = ui.mapRenderer;
      if (!mr) return;
      const isGM = ui.state?.isGM?.() === true;
      const nextId = cycleTokenId({
        tokens: ui.state?.tokens,
        activeMapId: ui.state?.map?.id ?? null,
        currentId: mr.selectedToken ?? null,
        dir,
        isVisible: isGM ? null : (t) => ui.state?.isTokenVisibleToPlayer?.(t) !== false,
      });
      if (!nextId) return;
      mr.setSelectedToken(nextId);
      announceTokenSelection(ui.state?.tokens?.get?.(nextId));
    });
    toolShortcuts.KeyN = cycleSelection(1);
    toolShortcuts['Shift+KeyN'] = cycleSelection(-1);
    // Only claims the press when there was a drawer to close, so a
    // modal's own Escape is never swallowed by the shell behind it.
    toolShortcuts.KeyF = singleKey((e) => {
      if (tableLookOn()) return;
      e.preventDefault();
      setFocusMode(ui.widgetManager?.userId, ui.widgetManager?.roomId, !focusModeSignal.value);
    });
    toolShortcuts.Escape = guarded(() => {
      if (cancelOneShotMapMode(ui)) return;
      closeOpenDrawer();
    });
    toolShortcuts.BracketRight = singleKey((e) => {
      if (!ui.state?.initiative?.active) return;
      const isGM = ui.state?.isGM?.() === true;
      const myTurn = typeof ui._isMyCombatTurn === 'function' ? ui._isMyCombatTurn() : false;
      if (!isGM && !myTurn) return;
      e.preventDefault();
      ui.nextTurn?.();
    });
    toolShortcuts.BracketLeft = singleKey((e) => {
      if (!ui.state?.initiative?.active) return;
      if (ui.state?.isGM?.() !== true) return;
      e.preventDefault();
      ui.prevTurn?.();
    });
    toolShortcuts.Slash = singleKey((e) => {
      e.preventDefault();
      if (e.shiftKey) showKeyboardHelp({ isGM: ui.state?.isGM?.() === true });
      else showCommandPalette(ui);
    });

    const unbind = tinykeys(window, { ...alwaysActive, ...toolShortcuts });
    return () => unbind();
  }, [ui]);
}
