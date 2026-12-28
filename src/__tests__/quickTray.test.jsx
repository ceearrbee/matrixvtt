/**
 * QuickTray - rpglog-style one-tap action row above the composer.
 *
 * Two buttons mapped to existing MatrixVTT functionality:
 *   check → ui.rollDice(<the ruleset's check dice>)
 *   ▶   → ui.nextTurn(), present only while an order is running
 *
 * Speaking mode is NOT here: it had four entry points and the
 * composer's Say / Describe / OOC pills are the surviving one. The
 * former ★ macros button opened a popup nothing rendered; macros live
 * in the DiceBar extras and the composer actions popover.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { QuickTray } from '../ui/QuickTray.jsx';
import { initiativeSignal } from '../state/signals.js';

function makeUi(opts = {}) {
  return {
    rollDice: vi.fn(),
    nextTurn: vi.fn(),
    _isMyCombatTurn: () => opts.myTurn ?? false,
    state: {
      settings: { systemConfig: { dice: { check: opts.check ?? '1d20' } } },
      isGM: () => opts.isGM ?? true,
      initiative: opts.initiative ?? { active: false, round: 0, order: [] },
    },
  };
}

beforeEach(() => {
  initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
});

afterEach(cleanup);

describe('QuickTray', () => {
  it('renders the two canonical buttons for the active player', () => {
    initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [{}] };
    const { container } = render(h(QuickTray, { ui: makeUi({ isGM: false, myTurn: true }) }));
    for (const k of ['check', 'next-turn']) {
      expect(container.querySelector(`[data-quick="${k}"]`), `missing ${k}`).not.toBeNull();
    }
    expect(container.querySelector('[data-quick="macros"]')).toBeNull();
    expect(container.querySelector('[data-quick="mode-toggle"]')).toBeNull();
  });

  it('the check button rolls the ruleset check dice', () => {
    const ui = makeUi({ check: '4dF' });
    const { container } = render(h(QuickTray, { ui }));
    const btn = container.querySelector('[data-quick="check"]');
    expect(btn.textContent).toBe('4dF');
    fireEvent.click(btn);
    expect(ui.rollDice).toHaveBeenCalledWith('4dF');
  });

  it('▶ end-turn button calls ui.nextTurn when it is the player turn', () => {
    initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [{}] };
    const ui = makeUi({ isGM: false, myTurn: true, initiative: { active: true } });
    const { container } = render(h(QuickTray, { ui }));
    const btn = container.querySelector('[data-quick="next-turn"]');
    expect(btn.disabled).toBe(false);
    expect(btn.getAttribute('aria-label')).toBe('End turn');
    expect(btn.getAttribute('title')).toBe('End turn');
    fireEvent.click(btn);
    expect(ui.nextTurn).toHaveBeenCalled();
  });

  it('▶ end-turn is hidden from players when it is not their turn', () => {
    initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [{}] };
    const { container } = render(h(QuickTray, { ui: makeUi({ isGM: false, myTurn: false }) }));
    expect(container.querySelector('[data-quick="next-turn"]')).toBeNull();
  });

  it('▶ next-turn is absent when no combat is active', () => {
    const { container } = render(h(QuickTray, { ui: makeUi() }));
    expect(container.querySelector('[data-quick="next-turn"]')).toBeNull();
  });
});
