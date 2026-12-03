/**
 * The star used to save only the highlighted die plus the mod box, so
 * 2d6 and advantage could never become macros. It now saves whatever
 * formula rolled last, and a formula that threw is never remembered.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { attachCombatMethods } from '../ui/combat-wiring.js';
import { DiceRoller } from '../dice-roller.js';
import { readDiceMacros } from '../ui/dice-macros.js';

const USER = '@me:hs';

function makeUi() {
  const ui = /** @type {any} */ ({
    state: { settings: { systemConfig: { rolls: {} } } },
    widgetManager: { userId: USER },
    diceRoller: new DiceRoller(),
    _toast: vi.fn(),
  });
  attachCombatMethods(ui);
  return ui;
}

beforeEach(() => localStorage.clear());

describe('star saves the last rolled formula', () => {
  it('saves a multi-die formula rolled through a macro or /roll', () => {
    const ui = makeUi();
    ui.rollMacro('2d6');
    ui.saveCurrentFormula();
    expect(readDiceMacros(USER)).toEqual(['2d6']);
  });

  it('saves an advantage roll with its modifier', () => {
    const ui = makeUi();
    document.body.innerHTML = '<input id="dice-modifier" value="3">';
    ui.rollWithAdvantage();
    ui.saveCurrentFormula();
    expect(readDiceMacros(USER)).toEqual(['2d20kh1+3']);
  });

  it('saves a quick die roll with the typed modifier', () => {
    const ui = makeUi();
    document.body.innerHTML = '<input id="dice-modifier" value="-2">';
    ui.rollDice('d20');
    ui.saveCurrentFormula();
    expect(readDiceMacros(USER)).toEqual(['1d20-2']);
  });

  it('keeps the newest roll, not the first', () => {
    const ui = makeUi();
    ui.rollMacro('2d6');
    ui.rollMacro('1d8+1');
    ui.saveCurrentFormula();
    expect(readDiceMacros(USER)).toEqual(['1d8+1']);
  });

  it('says "Already saved" and adds nothing when the formula is already a macro', () => {
    const ui = makeUi();
    ui.rollMacro('2d6');
    ui.saveCurrentFormula();
    ui._toast.mockClear();
    ui.saveCurrentFormula();
    expect(readDiceMacros(USER)).toEqual(['2d6']);
    expect(ui._toast).toHaveBeenCalledTimes(1);
    expect(ui._toast).toHaveBeenCalledWith('Already saved', 'info');
  });

  it('says to roll first when nothing has rolled', () => {
    const ui = makeUi();
    ui.saveCurrentFormula();
    expect(readDiceMacros(USER)).toEqual([]);
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/roll something first/i), 'info');
  });

  it('does not remember a formula that failed to roll', () => {
    expectConsoleError('Failed to roll formula "not dice"');
    const ui = makeUi();
    ui.rollMacro('1d8');
    ui.rollMacro('not dice');
    ui.saveCurrentFormula();
    expect(readDiceMacros(USER)).toEqual(['1d8']);
  });
});

describe('bad formula message', () => {
  it('gives two working examples', () => {
    expectConsoleError('Failed to roll formula "banana"');
    const ui = makeUi();
    ui.rollMacro('banana');
    const [message, kind] = ui._toast.mock.calls.at(-1);
    expect(kind).toBe('error');
    expect(message).toContain('Try 1d20+5 or 2d6');
    expect(message).toContain('banana');
  });
});
