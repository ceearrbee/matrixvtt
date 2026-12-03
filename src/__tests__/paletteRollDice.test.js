/**
 * The palette had no way to roll: a player who pressed Ctrl+K and typed
 * "roll" found nothing. "Roll dice" now fills the chat box with a
 * working /roll line, and the GM quickstart link no longer shows to
 * players.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildPaletteCommands } from '../ui/palette-commands.js';

const ui = /** @type {any} */ ({ widgetManager: { userId: '@me:m', roomId: '!r:m', isAppClient: true } });
const widgetUi = /** @type {any} */ ({ widgetManager: { userId: '@me:m', roomId: '!r:m', isAppClient: false } });
const find = (opts, id, forUi = ui) => buildPaletteCommands(forUi, opts).find((c) => c.id === id);

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<textarea id="chat-input"></textarea>';
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('Roll dice command', () => {
  it('is offered to a player and to a GM', () => {
    for (const isGM of [false, true]) {
      const cmd = find({ isGM, combatActive: false }, 'roll-dice');
      expect(cmd?.label, `isGM=${isGM}`).toBe('Roll dice');
      expect(cmd?.group).toBe('Play');
    }
  });

  it('is not offered in widget mode, where there is no chat box', () => {
    for (const isGM of [false, true]) {
      expect(find({ isGM, combatActive: false }, 'roll-dice', widgetUi), `isGM=${isGM}`).toBeUndefined();
    }
  });

  it('puts /roll 1d20 in the chat box with the formula selected', () => {
    const input = /** @type {HTMLTextAreaElement} */ (document.getElementById('chat-input'));
    find({ isGM: false, combatActive: false }, 'roll-dice').run();
    vi.runAllTimers();
    expect(input.value).toBe('/roll 1d20');
    expect(document.activeElement).toBe(input);
    expect(input.value.slice(input.selectionStart, input.selectionEnd)).toBe('1d20');
  });

  it('keeps what is already typed, focuses the box and fires no input event', () => {
    const input = /** @type {HTMLTextAreaElement} */ (document.getElementById('chat-input'));
    input.value = 'The door creaks open';
    const seen = vi.fn();
    input.addEventListener('input', seen);
    find({ isGM: false, combatActive: false }, 'roll-dice').run();
    vi.runAllTimers();
    expect(input.value).toBe('The door creaks open');
    expect(document.activeElement).toBe(input);
    expect(seen).not.toHaveBeenCalled();
  });

  it('tells the draft store, so a reload keeps the line', () => {
    const input = document.getElementById('chat-input');
    const seen = vi.fn();
    input.addEventListener('input', seen);
    find({ isGM: false, combatActive: false }, 'roll-dice').run();
    expect(seen).toHaveBeenCalledOnce();
  });
});

describe('GM quickstart', () => {
  it('shows to a GM', () => {
    expect(find({ isGM: true, combatActive: false }, 'gm-quickstart')).toBeTruthy();
  });

  it('is hidden from players', () => {
    expect(find({ isGM: false, combatActive: false }, 'gm-quickstart')).toBeUndefined();
  });
});
