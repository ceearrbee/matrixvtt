/**
 * Every control that implies privacy says plainly that the room can read
 * it: asides, hidden and GM-visible pages, and the campaign setup.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { cleanup } from '@testing-library/preact';
import { showKeyboardHelp } from '../ui/keyboard-help.js';
import { sendChatMessage } from '../ui/chat-send.js';
import { showPageForm } from '../ui/pages-panel.js';
import { createMinimalUI } from '../ui/ui-methods.js';
import {
  chatModeSignal, chatToneSignal, activeSceneSignal, replyContextSignal, speakAsSignal,
} from '../state/ui-signals.js';
import { tokensSignal, charactersSignal } from '../state/signals.js';

vi.mock('../map-renderer.js', () => ({
  MapRenderer: class { constructor() {} render() {} destroy() {} },
}));

beforeEach(() => {
  chatModeSignal.value = 'say';
  chatToneSignal.value = null;
  activeSceneSignal.value = null;
  replyContextSignal.value = null;
  speakAsSignal.value = '';
  tokensSignal.value = new Map();
  charactersSignal.value = new Map();
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('asides', () => {
  it('the keyboard help names the command an aside, not a whisper', () => {
    showKeyboardHelp();
    const text = document.querySelector('#kbd-help-modal').textContent;
    expect(text).toMatch(/\/w @user/);
    expect(text).toMatch(/aside/i);
    expect(text).not.toMatch(/whisper/i);
  });

  it('the sender’s own log line calls it an aside', async () => {
    const sendRoomEvent = vi.fn().mockResolvedValue({ event_id: '$e:m' });
    const ui = {
      widgetManager: { userId: '@me:m', sendRoomEvent },
      state: { tokens: new Map(), isGM: () => true, sendRoomEvent },
      _findTokenForSender: () => null,
      _log: vi.fn(),
      rollMacro: vi.fn(),
      mapRenderer: null,
    };
    await sendChatMessage(ui, '/w @bob:m meet me at the docks');
    const [, html] = ui._log.mock.calls.at(-1);
    expect(html).toMatch(/aside to/i);
    expect(html).not.toMatch(/whisper/i);
  });
});

describe('page visibility', () => {
  it('says a private or GM-visible page is still readable by the room', async () => {
    const ui = {
      state: { pages: new Map(), widgetManager: { userId: '@gm:hs' }, isGM: () => true },
      widgetManager: { userId: '@gm:hs' },
    };
    await showPageForm(ui);
    const hint = document.getElementById('page-visibility-hint');
    expect(hint).not.toBeNull();
    expect(document.getElementById('page-visibility').getAttribute('aria-describedby')).toBe('page-visibility-hint');
    expect(hint.textContent).toMatch(/everyone in this room can still read/i);
  });
});

describe('campaign setup', () => {
  it('the wizard says everyone in the room can read the campaign', async () => {
    const state = {
      tokens: new Map(), characters: new Map(), npcs: new Map(),
      items: new Map(), handouts: new Map(), tables: new Map(), maps: new Map(),
      settings: { systemConfig: null },
      constructor: { getGameSystemPresets: () => ({ dnd5e: { meta: { name: 'D&D 5e' } } }) },
    };
    const widgetManager = {
      userIdResolved: true, isAppClient: true,
      canEditRoomState: vi.fn().mockResolvedValue(true),
    };
    const ui = createMinimalUI(state, widgetManager, null);
    await ui.showFirstTimeSetup({ bypassAuthCheck: true });
    expect(document.getElementById('setup-wizard').textContent).toMatch(/treat this room as public/i);
  });
});
