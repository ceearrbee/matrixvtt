/**
 * A die rolls the moment it is clicked, so a modifier typed after it
 * applied to nothing. The mod box now sits before the dice, in the
 * desktop strip and in the phone popover.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { DiceBar } from '../ui/DiceBar.jsx';
import { ComposerActionsPopover } from '../ui/ComposerActionsPopover.jsx';
import { handleDiceRoll } from '../ui/dice-helpers.js';
import { VTT_EVENTS } from '../utils/constants.js';

function makeUi() {
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => false, tokens: new Map(), characters: new Map(),
      settings: { systemConfig: { rolls: {} } },
    },
    widgetManager: { userId: '@me:hs', isAppClient: true },
    _latestDiceResult: '',
    sendChatMessage: vi.fn(), setSpeakAs: vi.fn(),
  });
  ui.rollDice = (d) => handleDiceRoll(ui, d);
  return ui;
}

const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(cleanup);

describe('modifier before dice', () => {
  it('desktop strip: the mod input comes before d4', () => {
    const { container } = render(h(DiceBar, { ui: makeUi() }));
    fireEvent.click(container.querySelector('[data-dice-strip-toggle]'));
    expect(before(container.querySelector('#dice-modifier'), container.querySelector('[data-dice="d4"]'))).toBe(true);
  });

  it('phone popover: the mod input comes before d4', () => {
    const { container } = render(h(ComposerActionsPopover, {
      ui: makeUi(), selected: 'd20', onSelectedChange: () => {}, onClose: () => {},
    }));
    expect(before(container.querySelector('#dice-modifier'), container.querySelector('[data-dice="d4"]'))).toBe(true);
  });

  it('a modifier typed first applies to the next die click', () => {
    const seen = [];
    const on = (e) => seen.push(e.detail.expression);
    window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, on);
    const { container } = render(h(ComposerActionsPopover, {
      ui: makeUi(), selected: 'd20', onSelectedChange: () => {}, onClose: () => {},
    }));
    fireEvent.input(container.querySelector('#dice-modifier'), { target: { value: '4' } });
    fireEvent.click(container.querySelector('[data-dice="d8"]'));
    window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, on);
    expect(seen).toEqual(['1d8+4']);
  });
});
