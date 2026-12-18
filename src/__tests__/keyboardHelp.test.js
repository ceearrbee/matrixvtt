/**
 * Keyboard shortcut help panel - showKeyboardHelp
 *
 * Pressing ? (when not in an input) should show a modal listing all
 * keyboard shortcuts. The modal content must cover the known drawing-tool
 * keys (v/p/l/r/c/k/m/e/g) and the undo/redo shortcuts.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { showKeyboardHelp, shortcutRowsFor } from '../ui/keyboard-help.js';
import { lookSignal } from '../state/ui-signals.js';
import { LOOKS } from '../utils/ui-constants.js';

function makeUi() {
  return { _toast: vi.fn() };
}

describe('showKeyboardHelp', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('appends a modal dialog to the document body', () => {
    showKeyboardHelp();
    const modal = document.querySelector('[role="dialog"]');
    expect(modal).not.toBeNull();
  });

  it('modal lists the pointer tool shortcut', () => {
    showKeyboardHelp();
    expect(document.body.innerHTML).toMatch(/\bV\b/);
    expect(document.body.innerHTML.toLowerCase()).toMatch(/select/);
  });

  it('modal lists the pencil/draw tool shortcut', () => {
    showKeyboardHelp();
    expect(document.body.innerHTML).toMatch(/\bP\b/);
    expect(document.body.innerHTML.toLowerCase()).toMatch(/pencil|draw/);
  });

  it('modal lists undo and redo map action shortcuts', () => {
    showKeyboardHelp();
    expect(document.body.textContent).toContain('Undo last map action');
    expect(document.body.textContent).toContain('Redo map action');
    expect(document.body.textContent).not.toMatch(/drawing stroke/i);
  });

  it('lists the cone template key, which was registered but documented nowhere', () => {
    showKeyboardHelp();
    const keys = [...document.querySelectorAll('kbd')].map((k) => k.textContent);
    expect(keys).toContain('K');
    expect(document.body.textContent.toLowerCase()).toMatch(/cone/);
  });

  it('teaches arrow keys as the way into token movement, not the retired M', () => {
    showKeyboardHelp();
    const text = document.body.textContent;
    expect(text.toLowerCase()).toMatch(/arrow keys/);
    expect(text).not.toMatch(/movement mode/i);
  });

  it('modal includes a close button', () => {
    showKeyboardHelp();
    const close = document.querySelector('[data-modal-close], button[aria-label*="lose"]');
    expect(close).not.toBeNull();
  });

  it('documents the [ and ] combat turn shortcuts', () => {
    showKeyboardHelp({ isGM: true });
    const keys = [...document.querySelectorAll('kbd')].map((k) => k.textContent);
    expect(keys).toContain(']');
    expect(keys).toContain('[');
  });
});

describe('chat command reference', () => {
  it('lists the slash commands a dismissed tour would otherwise hide forever', () => {
    showKeyboardHelp(/** @type {any} */ ({}));
    try {
      const text = document.body.textContent;
      for (const cmd of ['/roll', '/w', '/as', '/asd']) {
        expect(text, `missing ${cmd}`).toContain(cmd);
      }
      expect(text).toMatch(/chat commands/i);
    } finally {
      document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
    }
  });

  it('says /w is readable by other room members instead of promising privacy', () => {
    showKeyboardHelp(/** @type {any} */ ({}));
    try {
      const text = document.body.textContent;
      expect(text).toContain('Aside to one player (others can read it in Element)');
      expect(text).not.toMatch(/whisper privately/i);
    } finally {
      document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
    }
  });
});

describe('shortcuts by role', () => {
  const keysFor = (isGM) => shortcutRowsFor(isGM).map((r) => r.key);
  const descriptionsFor = (isGM) => shortcutRowsFor(isGM).map((r) => r.desc).join('\n');

  it('hides GM map tools, previous turn and debug mode from players', () => {
    const keys = keysFor(false);
    for (const gmKey of ['W', 'O', 'I', '[', 'Ctrl+Shift+D']) expect(keys, gmKey).not.toContain(gmKey);
    expect(descriptionsFor(false)).not.toMatch(/debug/i);
  });

  it('keeps every player shortcut for players', () => {
    const keys = keysFor(false);
    for (const key of ['V', 'P', 'M', 'K', ']', 'G', 'Ctrl+K', '?']) expect(keys, key).toContain(key);
  });

  it('shows a GM everything', () => {
    const keys = keysFor(true);
    for (const key of ['W', 'O', 'I', '[', ']', 'Ctrl+Shift+D']) expect(keys, key).toContain(key);
  });

  it('opens the modal in the player view unless the caller says GM', () => {
    document.body.innerHTML = '';
    showKeyboardHelp();
    expect(document.body.textContent).not.toMatch(/debug mode/i);
    document.body.innerHTML = '';
    showKeyboardHelp({ isGM: true });
    expect(document.body.textContent).toMatch(/debug mode/i);
    document.body.innerHTML = '';
  });
});

describe('the Focus mode row', () => {
  afterEach(() => { lookSignal.value = LOOKS.TABLE; });

  it('is listed in Classic, which has side rails to hide, and not in Table', () => {
    lookSignal.value = LOOKS.CLASSIC;
    expect(shortcutRowsFor(false).map((r) => r.key)).toContain('F');
    lookSignal.value = LOOKS.TABLE;
    expect(shortcutRowsFor(false).map((r) => r.key)).not.toContain('F');
  });
});
