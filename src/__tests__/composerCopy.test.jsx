/**
 * The composer teaches itself in plain words. The placeholder is one
 * line, the Out of character pill spells its name out, and the persona
 * help matches the role that reads it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { DiceBar } from '../ui/DiceBar.jsx';
import { ChatModePills } from '../ui/composer/dice-controls.jsx';
import { HELP_TERMS } from '../ui/help-terms.js';
import { chatModeSignal } from '../state/ui-signals.js';

function makeUi(isGM = false) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      tokens: new Map([['t1', { id: 't1', name: 'Mira', owner_user_id: '@me:hs' }]]),
      characters: new Map(),
      settings: { systemConfig: { rolls: {} } },
    },
    widgetManager: { userId: '@me:hs', isAppClient: true },
    _latestDiceResult: '',
    sendChatMessage: vi.fn(), setSpeakAs: vi.fn(), rollDice: vi.fn(),
  });
}

beforeEach(() => { chatModeSignal.value = 'say'; });
afterEach(cleanup);

describe('placeholder', () => {
  it('reads "Message the table" with no key hints', () => {
    const { container } = render(h(DiceBar, { ui: makeUi() }));
    const placeholder = container.querySelector('#chat-input').getAttribute('placeholder');
    expect(placeholder).toBe('Message the table');
  });

  it('names the other two modes without hints', () => {
    const placeholderIn = (mode) => {
      chatModeSignal.value = mode;
      const { container, unmount } = render(h(DiceBar, { ui: makeUi() }));
      const text = container.querySelector('#chat-input').getAttribute('placeholder');
      unmount();
      return text;
    };
    const describing = placeholderIn('describe');
    const outOfCharacter = placeholderIn('ooc');
    for (const text of [describing, outOfCharacter]) {
      expect(text).not.toMatch(/Ctrl|Shift|markdown|\/w/);
    }
    expect(describing).toBe('Describe an action');
    expect(outOfCharacter).toMatch(/out of character/i);
  });
});

describe('Out of character pill', () => {
  it('shows the full name with OOC kept for narrow widths', () => {
    const { container } = render(h(ChatModePills, {}));
    const pill = container.querySelector('[data-chat-mode="ooc"]');
    expect(pill.querySelector('.chat-mode__full').textContent).toBe('Out of character');
    expect(pill.querySelector('.chat-mode__short').textContent).toBe('OOC');
    expect(pill.querySelector('.chat-mode__short').getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps "Out of character" as its accessible name', () => {
    const { container } = render(h(ChatModePills, {}));
    expect(container.querySelector('[data-chat-mode="ooc"]').getAttribute('aria-label')).toBe('Out of character');
  });
});

describe('persona help matches the role', () => {
  const personaHelp = (isGM) => {
    const { container } = render(h(DiceBar, { ui: makeUi(isGM) }));
    return container.querySelector('#speak-as-select')
      .parentElement.querySelector('.help-icon').getAttribute('title');
  };

  it('a player is told about their own characters', () => {
    expect(personaHelp(false)).toBe(HELP_TERMS.personaPlayer.short);
  });

  it('the GM is told about NPCs', () => {
    expect(personaHelp(true)).toBe(HELP_TERMS.persona.short);
  });
});
