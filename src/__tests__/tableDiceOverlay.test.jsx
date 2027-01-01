/** A throw lands over the whole table, says its result once, and clears by itself. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act } from '@testing-library/preact';
import { DiceOverlay } from '../ui/table/DiceOverlay.jsx';
import { throwPlaces } from '../ui/table/throw-places.js';
import { changeTotal } from '../ui/table/felt.js';
import { lastThrowSignal } from '../state/ui-signals.js';
import { resolveAttack } from '../ui/attack-modal.js';
import { VTT_EVENTS } from '../utils/constants.js';

describe('where dice land', () => {
  it.each([[1280, 800, 132], [390, 844, 88], [640, 400, 88]])('is apart from each other and above the result, at %ix%i', (width, height, size) => {
    for (const random of [() => 0, () => 0.5, () => 0.999]) {
      const at = throwPlaces(6, random).map((p) => ({ x: (p.x / 100) * width, y: (p.y / 100) * height }));
      expect(at).toHaveLength(6);
      at.forEach((a, i) => {
        expect(a.y + size / 2).toBeLessThan(height * 0.7);
        at.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(size * 0.7));
      });
    }
  });
});

describe('a throw', () => {
  const ui = /** @type {any} */ ({ state: { isGM: () => true, tokens: new Map(), characters: new Map(), npcs: new Map(), settings: {}, getCurrentCharacter: () => null } });
  const roll = (detail) => act(() => {
    window.dispatchEvent(new CustomEvent(VTT_EVENTS.DICE_ROLL_RESULT, { detail: { modifiers: 0, label: '', visibility: 'public', ...detail } }));
  });
  const after = (ms) => act(() => { vi.advanceTimersByTime(ms); });
  const dice = (c) => [...c.querySelectorAll('.throw-die')].map((d) => d.dataset.shows);
  const card = (c) => c.querySelector('[role="status"]').textContent + (c.querySelector('.throw-card')?.textContent ?? '');

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => {
    act(() => { cleanup(); });
    vi.useRealTimers();
    document.documentElement.classList.remove('reduced-motion');
  });

  it('shows its dice and its result, and both clear by themselves', () => {
    const { container } = render(h(DiceOverlay, { ui }));
    expect(card(container)).toBe('');
    roll({ expression: '2d6+4', results: [5, 3], total: 12, label: 'Sneak Attack' });
    expect(dice(container)).toEqual(['5', '3']);
    expect(card(container)).toContain('12');
    expect(card(container)).toContain('Sneak Attack');
    expect(card(container)).toContain('2d6+4 (5, 3)');
    after(2500);
    expect(dice(container)).toHaveLength(2);
    after(1500);
    expect(dice(container)).toEqual([]);
    expect(card(container)).toBe('');
    expect(lastThrowSignal.value.roll.total).toBe(12);
  });

  it('takes the place of the one before it, and lies there for its own full time', () => {
    const { container } = render(h(DiceOverlay, { ui }));
    roll({ expression: '1d20', results: [7], total: 7 });
    after(2500);
    roll({ expression: '1d4', results: [2], total: 2 });
    expect(dice(container)).toEqual(['2']);
    after(2500);
    expect(dice(container)).toEqual(['2']);
  });

  it('names how many dice it does not draw', () => {
    const { container } = render(h(DiceOverlay, { ui }));
    roll({ expression: '8d6', results: [1, 2, 3, 4, 5, 6, 1, 2], total: 24 });
    expect(dice(container)).toHaveLength(6);
    expect(card(container)).toContain('and 2 more dice');
  });

  it('says a changed total after the dice are gone, without throwing them again', () => {
    const { container } = render(h(DiceOverlay, { ui }));
    roll({ expression: '4dF', results: [1, 0, 0, 0], total: 3, label: 'Careful', check: { characterId: 'c', total: 3 } });
    after(4000);
    act(() => { changeTotal(5); });
    expect(card(container)).toContain('5');
    expect(dice(container)).toEqual([]);
  });

  it('lies still for people who want less motion, for the same time', () => {
    document.documentElement.classList.add('reduced-motion');
    const { container } = render(h(DiceOverlay, { ui }));
    roll({ expression: '1d20', results: [7], total: 7 });
    expect(container.querySelector('.dice-overlay').getAttribute('data-still')).toBe('true');
    after(2500);
    expect(dice(container)).toEqual(['7']);
  });

  it('is a stranger to the focus and hides its pictures from a screen reader', () => {
    const { container } = render(h(DiceOverlay, { ui }));
    roll({ expression: '1d20', results: [7], total: 7 });
    expect(container.querySelector('button, input, [tabindex]')).toBeNull();
    expect(container.querySelector('.throw-die').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('lands an attack with its damage', async () => {
    const attacker = { ...ui, state: { ...ui.state, tokens: new Map([['a', { id: 'a', name: 'Aria' }], ['b', { id: 'b', name: 'Orc', ac: 10 }]]) } };
    const results = [{ rolls: [15], result: 22 }, { rolls: [4, 3], result: 11 }];
    attacker.diceRoller = { roll: () => results.shift() };
    attacker.chat = { _send: async () => true };
    const { container } = render(h(DiceOverlay, { ui: attacker }));
    await act(async () => { await resolveAttack(attacker, 'a', 'b', { name: 'Axe', attack_bonus: 7, damage: '2d6+4', damage_type: 'slashing' }, null); });
    expect(dice(container)).toEqual(['15', '4', '3']);
    expect(card(container)).toContain('22');
    expect(card(container)).toContain('Aria: Axe');
    expect(card(container)).toContain('11 slashing damage');
  });
});
