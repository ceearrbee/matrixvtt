/** The quick-roll path takes a bare face ("d20") and full notation ("4dF"), both with the modifier field. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handleDiceRoll } from '../ui/dice-helpers.js';
import { DiceRoller } from '../dice-roller.js';
import { VTT_EVENTS } from '../utils/constants.js';

const ui = /** @type {any} */ ({ diceRoller: new DiceRoller(), _toast: vi.fn() });
let results;
const record = (e) => results.push(e.detail);

beforeEach(() => {
  results = [];
  document.body.innerHTML = '<input id="dice-modifier" value="0">';
  window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, record);
});
afterEach(() => {
  window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, record);
  document.body.innerHTML = '';
});
const setModifier = (v) => { /** @type {any} */ (document.getElementById('dice-modifier')).value = v; };

describe('handleDiceRoll', () => {
  it.each([['1d20', 1], ['4dF', 4], ['2d6', 2], ['d8', 1]])('rolls %s', (notation, count) => {
    handleDiceRoll(ui, notation);
    expect(results).toHaveLength(1);
    expect(results[0].results).toHaveLength(count);
    expect(Number.isFinite(results[0].total)).toBe(true);
  });

  it.each([['2', '4dF+2', 2], ['-1', '4dF-1', -1]])('adds the modifier %s to notation', (mod, expression, value) => {
    setModifier(mod);
    handleDiceRoll(ui, '4dF');
    expect(results[0].expression).toBe(expression);
    expect(results[0].modifiers).toBe(value);
  });
});
