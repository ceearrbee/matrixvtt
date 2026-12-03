/**
 * Roll visibility: Public posts to the room, Hidden posts with a GM-only
 * flag that only the GM and the roller see in the app, Self never leaves
 * the browser. The choice is remembered per user.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { handleDiceRollResult } from '../ui/state-updater.js';
import { postDiceRollToChat } from '../chat/announcements.js';
import { isWhisperVisible, gmOnlyTag } from '../ui/chat-helpers.js';
import { readRollVisibility, setRollVisibility, loadRollVisibility } from '../ui/roll-visibility.js';
import { rollVisibilitySignal } from '../state/ui-signals.js';
import { ExtraRolls } from '../ui/composer/dice-controls.jsx';

const roll = { expression: '1d20', results: [12], modifiers: 0, total: 12, label: '' };

function makeUi() {
  return {
    updateDiceResult: vi.fn(),
    _log: vi.fn(),
    _toast: vi.fn(),
    chat: { postDiceRollToChat: vi.fn().mockResolvedValue(undefined) },
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  rollVisibilitySignal.value = 'public';
});

describe('handleDiceRollResult', () => {
  it('posts a public roll to chat', async () => {
    const ui = makeUi();
    await handleDiceRollResult(ui, { detail: { ...roll, visibility: 'public' } });
    expect(ui.chat.postDiceRollToChat).toHaveBeenCalledOnce();
  });

  it('keeps a self roll in the local log only', async () => {
    const ui = makeUi();
    await handleDiceRollResult(ui, { detail: { ...roll, visibility: 'self' } });
    expect(ui.chat.postDiceRollToChat).not.toHaveBeenCalled();
    expect(ui._log.mock.calls[0][1]).toContain('only you');
  });

  it('posts a hidden roll and marks it in the local log', async () => {
    const ui = makeUi();
    await handleDiceRollResult(ui, { detail: { ...roll, visibility: 'hidden' } });
    expect(ui.chat.postDiceRollToChat).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'hidden' }));
    expect(ui._log.mock.calls[0][1]).toContain('GM only');
  });
});

describe('postDiceRollToChat', () => {
  function makeChat() {
    return { state: {}, clientManager: { userId: '@ann:x' }, _send: vi.fn().mockResolvedValue(undefined) };
  }

  it('flags a hidden roll as GM only in the event content', async () => {
    const chat = makeChat();
    await postDiceRollToChat(chat, { ...roll, visibility: 'hidden' });
    expect(chat._send).toHaveBeenCalledWith(
      expect.stringContaining('rolled 1d20'),
      { vtt_visibility: 'gm', vtt_action: expect.objectContaining({ type: 'roll' }) },
    );
  });

  it('sends a public roll without the flag', async () => {
    const chat = makeChat();
    await postDiceRollToChat(chat, { ...roll, visibility: 'public' });
    expect(chat._send.mock.calls[0][1]).not.toHaveProperty('vtt_visibility');
  });
});

describe('isWhisperVisible with a GM-only roll', () => {
  const msg = { sender: '@ann:x', vtt_visibility: 'gm' };

  it('shows it to the roller and the GM', () => {
    expect(isWhisperVisible(msg, '@ann:x', false)).toBe(true);
    expect(isWhisperVisible(msg, '@gm:x', true)).toBe(true);
  });

  it('hides it from other players', () => {
    expect(isWhisperVisible(msg, '@bob:x', false)).toBe(false);
  });
});

describe('roll visibility storage', () => {
  it('remembers the choice per user', () => {
    setRollVisibility('@ann:x', 'self');
    expect(readRollVisibility('@ann:x')).toBe('self');
    expect(readRollVisibility('@bob:x')).toBe('public');
    expect(rollVisibilitySignal.value).toBe('self');
  });

  it('falls back to public for an unknown stored value', () => {
    localStorage.setItem('vtt:roll-visibility::@ann:x', 'shout');
    loadRollVisibility('@ann:x');
    expect(rollVisibilitySignal.value).toBe('public');
  });
});

describe('roll visibility picker', () => {
  function renderExtras(ui) {
    return render(h('div', {}, ExtraRolls({ ui })));
  }

  it('sets the mode from a labelled select', () => {
    const ui = { setRollVisibility: vi.fn(), state: { settings: {} } };
    const { getByLabelText } = renderExtras(ui);
    fireEvent.change(getByLabelText('Who sees your rolls'), { target: { value: 'self' } });
    expect(ui.setRollVisibility).toHaveBeenCalledWith('self');
  });

  it('notes that other apps still show a hidden roll', () => {
    rollVisibilitySignal.value = 'hidden';
    const { getByText } = renderExtras({ state: { settings: {} } });
    expect(getByText(/Other chat apps still show it/)).toBeTruthy();
  });
});

describe('gmOnlyTag', () => {
  it('marks a GM-only message for the GM reading it', () => {
    expect(gmOnlyTag({ vtt_visibility: 'gm' })).toContain('[GM only]');
  });

  it('adds nothing to a public message', () => {
    expect(gmOnlyTag({})).toBe('');
  });
});
