/**
 * "Next turn" waits for a turn to be next.
 *
 * The phone composer already renders the button only while an order is
 * running. The desktop quick tray rendered it permanently and disabled,
 * so every table that has never rolled initiative - including every
 * brand-new one - carries a dead control in the chat column forever.
 * Two surfaces, one answer: the phone's.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import { QuickTray } from '../ui/QuickTray.jsx';
import { DiceBar } from '../ui/DiceBar.jsx';
import { initiativeSignal } from '../state/signals.js';

function makeUi({ active = false, isGM = true, myTurn = false } = {}) {
  initiativeSignal.value = { active, round: active ? 1 : 0, current_index: 0, order: [] };
  return /** @type {any} */ ({
    rollDice: () => {},
    nextTurn: () => {},
    _isMyCombatTurn: () => myTurn,
    state: {
      isGM: () => isGM,
      tokens: new Map(),
      characters: new Map(),
      settings: { systemConfig: { dice: { check: '1d20' } } },
    },
    widgetManager: { isAppClient: true },
  });
}

function mount(host, active, opts = {}) {
  render(h(QuickTray, { ui: makeUi({ active, ...opts }) }), host);
}

describe('QuickTray End turn', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  afterEach(() => {
    render(null, host);
    vi.restoreAllMocks();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
  });

  it('is absent while no combat is running', () => {
    mount(host, false);
    expect(host.querySelector('[data-quick="next-turn"]')).toBeNull();
  });

  it('appears for GM when combat starts with "End turn" label and title', () => {
    mount(host, true, { isGM: true });
    const btn = host.querySelector('[data-quick="next-turn"]');
    expect(btn).not.toBeNull();
    expect(btn.disabled).toBe(false);
    expect(btn.getAttribute('title')).toBe('End turn');
    expect(btn.getAttribute('aria-label')).toBe('End turn');
  });

  it('hides End turn from a player when it is not their turn, and shows it on their turn', () => {
    mount(host, true, { isGM: false, myTurn: false });
    expect(host.querySelector('[data-quick="next-turn"]')).toBeNull();

    mount(host, true, { isGM: false, myTurn: true });
    const btn = host.querySelector('[data-quick="next-turn"]');
    expect(btn).not.toBeNull();
    expect(btn.getAttribute('aria-label')).toBe('End turn');
  });

  it('never leaves a disabled next-turn button on screen', () => {
    mount(host, false);
    mount(host, true);
    mount(host, false);
    expect(host.querySelector('[data-quick="next-turn"]')).toBeNull();
  });

  it('keeps the check roll available in both states', () => {
    mount(host, false);
    expect(host.querySelector('[data-quick="check"]')).not.toBeNull();
    mount(host, true);
    expect(host.querySelector('[data-quick="check"]')).not.toBeNull();
  });

  it('DiceBar mobile End turn button is labeled "End turn" and hidden from players off-turn', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(h(DiceBar, { ui: makeUi({ active: true, isGM: false, myTurn: false }) }), host);
    expect(host.querySelector('.composer-next-turn')).toBeNull();

    render(h(DiceBar, { ui: makeUi({ active: true, isGM: false, myTurn: true }) }), host);
    const playerBtn = host.querySelector('.composer-next-turn');
    expect(playerBtn).not.toBeNull();
    expect(playerBtn.getAttribute('aria-label')).toBe('End turn');
    expect(playerBtn.getAttribute('title')).toBe('End turn');
  });
});
