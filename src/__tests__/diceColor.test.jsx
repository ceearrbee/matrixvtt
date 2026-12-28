/** Each player's own dice colour: saved in this browser, and sent with a roll so that others see it. */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, screen } from '@testing-library/preact';
import { rollField } from '../chat/vtt-action.js';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { applyAccessibilitySettings, getAccessibilitySettings, setAccessibilitySetting } from '../ui/settings-helpers.js';
import { diceColorSignal } from '../state/ui-signals.js';
import { DiceTray } from '../ui/table/DiceTray.jsx';

const roll = { total: 5, expression: '1d6', results: [5] };
const received = (color) => parseVttAction({ v: 1, type: 'roll', action_id: 'a', roll: { total: 5, dice: { expression: '1d6', results: [5], color } } });
const ui = /** @type {any} */ ({ state: { settings: {}, isGM: () => false }, rollDice: () => {} });

beforeEach(() => { localStorage.clear(); diceColorSignal.value = null; });
afterEach(cleanup);

describe('the dice colour', () => {
  it('is saved, and is back after a reload', () => {
    setAccessibilitySetting('dice_color', '#aa3322');
    expect(diceColorSignal.value).toBe('#aa3322');
    diceColorSignal.value = null;
    applyAccessibilitySettings();
    expect(diceColorSignal.value).toBe('#aa3322');
  });

  it('is none when the saved value is no colour', () => {
    localStorage.setItem('vtt:accessibility', JSON.stringify({ dice_color: 'url(x)' }));
    applyAccessibilitySettings();
    expect(diceColorSignal.value).toBeNull();
  });

  it('goes out with the dice of a public roll, and only when one is chosen', () => {
    expect(rollField(roll).dice).not.toHaveProperty('color');
    diceColorSignal.value = '#aa3322';
    expect(rollField(roll).dice.color).toBe('#aa3322');
    expect(rollField({ ...roll, visibility: 'hidden' })).toEqual({ total: 5 });
  });

  it('comes in only as a hex colour', () => {
    expect(received('#aa3322').roll.dice.color).toBe('#aa3322');
    expect(received('red;background:url(x)')).toBeNull();
  });

  it('is chosen under Options, and can go back to the colour of the token', () => {
    render(h(DiceTray, { ui, entity: null, color: '#336699' }));
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    const picker = /** @type {HTMLInputElement} */ (screen.getByLabelText('Colour of my dice'));
    expect(picker.value).toBe('#336699');
    fireEvent.input(picker, { target: { value: '#22aa55' } });
    fireEvent.change(picker, { target: { value: '#22aa55' } });
    expect(getAccessibilitySettings().dice_color).toBe('#22aa55');
    fireEvent.click(screen.getByRole('button', { name: "Use my token's colour" }));
    expect(diceColorSignal.value).toBeNull();
  });
});
