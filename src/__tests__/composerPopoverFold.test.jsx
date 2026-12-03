/**
 * The phone dice popover showed 17 controls flat. It keeps the dice,
 * the modifier, Adv/Dis and Roll in view and folds the rest under
 * "More options". The gear that opens it carries a visible "Dice" label.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';

vi.mock('../ui/useIsMobile.js', () => ({ useIsMobile: () => true, isMobileViewport: () => true }));

const { ComposerActionsPopover } = await import('../ui/ComposerActionsPopover.jsx');
const { DiceBar } = await import('../ui/DiceBar.jsx');
const { activeSceneSignal, chatModeSignal } = await import('../state/ui-signals.js');

function makeUi() {
  return /** @type {any} */ ({
    rollDice: vi.fn(), rollWithAdvantage: vi.fn(), rollWithDisadvantage: vi.fn(),
    setRollVisibility: vi.fn(), saveCurrentFormula: vi.fn(), rollMacro: vi.fn(),
    state: {
      isGM: () => false, tokens: new Map(), characters: new Map(),
      settings: { systemConfig: { rolls: { advantage: true, disadvantage: true } } },
    },
    widgetManager: { userId: '@me:hs', isAppClient: true },
    _latestDiceResult: '',
    sendChatMessage: vi.fn(), setSpeakAs: vi.fn(),
  });
}

const mountPopover = () => render(h(ComposerActionsPopover, {
  ui: makeUi(), selected: 'd20', onSelectedChange: () => {}, onClose: () => {},
}));

const CONTROLS = 'button, input, select, textarea, [role="radio"]';
const visibleControls = (root) => [...root.querySelectorAll(CONTROLS)]
  .filter((el) => !el.closest('details:not([open])') || el.matches('summary'));

afterEach(() => {
  cleanup();
  activeSceneSignal.value = null;
  chatModeSignal.value = 'say';
});

describe('popover first view', () => {
  it('shows six dice, the modifier, Adv, Dis and Roll outside any fold', () => {
    const { container } = mountPopover();
    for (const d of ['d4', 'd6', 'd8', 'd10', 'd12', 'd20']) {
      expect(container.querySelector(`[data-dice="${d}"]`), d).toBeTruthy();
      expect(container.querySelector(`[data-dice="${d}"]`).closest('details'), d).toBeNull();
    }
    for (const sel of ['#dice-modifier', '#adv-roll-btn', '#dis-roll-btn', '#roll-dice']) {
      expect(container.querySelector(sel), sel).toBeTruthy();
      expect(container.querySelector(sel).closest('details'), sel).toBeNull();
    }
  });

  it('shows at most 14 controls before "More options" opens, down from 18', () => {
    const { container } = mountPopover();
    expect(visibleControls(container.querySelector('.composer-popover')).length).toBeLessThanOrEqual(14);
  });
});

describe('More options fold', () => {
  const fold = (container) => [...container.querySelectorAll('details')]
    .find((d) => d.querySelector(':scope > summary')?.textContent === 'More options');

  it('starts collapsed', () => {
    const f = fold(mountPopover().container);
    expect(f).toBeTruthy();
    expect(f.hasAttribute('open')).toBe(false);
  });

  it('holds roll visibility, save, macros, speaking mode and Start a scene', () => {
    const { container } = mountPopover();
    const f = fold(container);
    for (const sel of ['#roll-visibility-select', '#save-formula-btn', '#dice-macros-select', '[data-chat-mode="say"]']) {
      expect(f.querySelector(sel), sel).toBeTruthy();
    }
    expect(f.textContent).toContain('Start a scene');
  });

  it('leaves out Start a scene while a scene is active', () => {
    activeSceneSignal.value = { eventId: '$s', title: 'The Crypt' };
    const f = fold(mountPopover().container);
    expect(f.textContent).not.toContain('Start a scene');
  });
});

describe('phone placeholder', () => {
  it('is one word, because the input is about 125px wide', () => {
    const { container } = render(h(DiceBar, { ui: makeUi() }));
    expect(container.querySelector('#chat-input').getAttribute('placeholder')).toBe('Message');
  });
});

describe('gear button', () => {
  it('shows the word Dice and keeps a plain accessible name', () => {
    const { container } = render(h(DiceBar, { ui: makeUi() }));
    const gear = container.querySelector('.composer-action-toggle');
    expect(gear.textContent).toContain('Dice');
    expect(gear.getAttribute('aria-label')).toBe('Open dice');
    fireEvent.click(gear);
    expect(gear.getAttribute('aria-label')).toBe('Close dice');
    expect(container.querySelector('.composer-popover').getAttribute('aria-label')).toBe('Dice and speaking mode');
  });
});
