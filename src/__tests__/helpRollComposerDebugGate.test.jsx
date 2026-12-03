/**
 * Item 6G:
 * 1. Remove nonexistent !roll / !r from Help modal (keep /r alias for /roll).
 * 2. fireFormulaRoll / rollMacro return boolean so sendChatMessage + sendChatInput
 *    preserve the typed /roll text when rolling fails.
 * 3. Gate "Toggle debug bar" in Settings and $mod+Shift+KeyD on isGM.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, act } from '@testing-library/preact';
import { showKeyboardHelp } from '../ui/keyboard-help.js';
import { fireFormulaRoll } from '../ui/dice-helpers.js';
import { attachCombatMethods } from '../ui/combat-wiring.js';
import { sendChatMessage } from '../ui/chat-send.js';
import { sendChatInput, readDraft, writeDraft } from '../ui/chat-composer-helpers.js';
import { openSettingsModal } from '../ui/Settings.jsx';
import { useKeyboardShortcuts } from '../ui/useKeyboardShortcuts.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { withFacade } from './helpers/withFacade.js';

beforeEach(() => {
  document.body.innerHTML = '';
  sessionStorage.clear();
});

afterEach(() => {
  closeAllOpenModals();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Item 6G: Help modal removes !roll / !r', () => {
  it('lists /roll and /r without nonexistent !roll or !r', () => {
    act(() => { showKeyboardHelp(); });
    const text = document.querySelector('#kbd-help-modal')?.textContent || '';
    expect(text).toContain('/roll');
    expect(text).toContain('/r');
    expect(text).not.toContain('!roll');
    expect(text).not.toContain('!r');
  });
});

describe('Item 6G: preserve composer on failed /roll', () => {
  it('fireFormulaRoll returns false when diceRoller throws and true when it succeeds', () => {
    expectConsoleError('[DiceHelpers] Failed to roll formula "bad-dice": bad formula');
    const ui = /** @type {any} */ ({
      diceRoller: {
        roll: vi.fn((f) => {
          if (f === 'bad-dice') throw new Error('bad formula');
          return { formula: f, rolls: [10], modifier: 0, result: 10 };
        }),
      },
      _toast: vi.fn(),
    });
    expect(fireFormulaRoll(ui, 'bad-dice')).toBe(false);
    expect(fireFormulaRoll(ui, '1d20')).toBe(true);
  });

  it('sendChatInput keeps the typed /roll text and draft when rollMacro fails', async () => {
    expectConsoleError('[DiceHelpers] Failed to roll formula "notdice": invalid');
    const input = document.createElement('textarea');
    input.value = '/roll notdice';
    writeDraft('!r:s', '/roll notdice');

    const ui = /** @type {any} */ ({
      state: withFacade({ isGM: () => true, tokens: new Map(), settings: { systemConfig: {} } }),
      diceRoller: { roll: vi.fn(() => { throw new Error('invalid'); }) },
      _toast: vi.fn(),
      widgetManager: { userId: '@u:s' },
    });
    attachCombatMethods(ui);

    await sendChatInput(input, '!r:s', (val) => sendChatMessage(ui, val));

    expect(input.value).toBe('/roll notdice');
    expect(readDraft('!r:s')).toBe('/roll notdice');
  });
});

describe('Item 6G: gate debug bar toggle on isGM', () => {
  function settingsUi(isGM) {
    const state = withFacade({
      isGM: () => isGM,
      settings: { name: 'Test', system: 'dnd5e', grid_px: 40, gm_user_ids: [] },
      constructor: { getGameSystemPresets: () => ({ dnd5e: { meta: { name: 'D&D 5e' } } }) },
      roomMembers: [],
      characters: new Map(),
      npcs: new Map(),
    });
    return /** @type {any} */ ({
      state,
      widgetManager: { userId: isGM ? '@gm:s' : '@p:s', roomId: '!r:s' },
      chat: { announcements: {} },
      toggleDebugMode: vi.fn(),
    });
  }

  it('hides #toggle-debug-bar in Settings for players and shows it for GMs', () => {
    act(() => { openSettingsModal(settingsUi(false), { saveSettings: vi.fn() }, { initialSection: 'about' }); });
    expect(document.querySelector('#toggle-debug-bar')).toBeNull();
    closeAllOpenModals();

    act(() => { openSettingsModal(settingsUi(true), { saveSettings: vi.fn() }, { initialSection: 'about' }); });
    expect(document.querySelector('#toggle-debug-bar')).toBeTruthy();
  });

  it('gates $mod+Shift+KeyD shortcut on isGM', () => {
    function Host({ ui }) { useKeyboardShortcuts(ui); return null; }
    const playerUi = /** @type {any} */ ({
      state: { isGM: () => false },
      toggleDebugMode: vi.fn(),
      widgetManager: { userId: '@p:s', roomId: '!r:s' },
    });
    const { unmount } = render(h(Host, { ui: playerUi }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    expect(playerUi.toggleDebugMode).not.toHaveBeenCalled();
    unmount();
  });
});
