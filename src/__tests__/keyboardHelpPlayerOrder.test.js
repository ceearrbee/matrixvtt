/**
 * A player opening keyboard help scrolled past 24 key rows, most of them
 * GM and map tools, before reaching the chat commands. Players now see
 * the chat commands first. A GM keeps the key table first.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { showKeyboardHelp } from '../ui/keyboard-help.js';

afterEach(() => { document.body.innerHTML = ''; });

const position = (needle) => {
  const root = document.querySelector('#kbd-help-modal');
  const nodes = [...root.querySelectorAll('h3, kbd')];
  return nodes.findIndex((n) => n.textContent === needle);
};

describe('keyboard help order', () => {
  it('lists chat commands before key rows for a player', () => {
    showKeyboardHelp({ isGM: false });
    expect(position('Chat commands')).toBeGreaterThanOrEqual(0);
    expect(position('Chat commands')).toBeLessThan(position('V'));
    expect(position('Chat commands')).toBeLessThan(position('/roll 1d20+5'));
    expect(position('/roll 1d20+5')).toBeLessThan(position('V'));
  });

  it('labels the key table that follows', () => {
    showKeyboardHelp({ isGM: false });
    expect(position('Keys')).toBeGreaterThan(position('/asd Name'));
    expect(position('Keys')).toBeLessThan(position('V'));
  });

  it('keeps the key table first for a GM', () => {
    showKeyboardHelp({ isGM: true });
    expect(position('V')).toBeLessThan(position('Chat commands'));
  });

  it('still lists every chat command and the Ctrl+K row for a player', () => {
    showKeyboardHelp({ isGM: false });
    const keys = [...document.querySelectorAll('kbd')].map((k) => k.textContent);
    for (const k of ['/roll 1d20+5', '/w @user', '/as Name', '/asd Name', 'Ctrl+K']) expect(keys, k).toContain(k);
  });
});
