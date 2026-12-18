/** Saved dice macros can be deleted from the dice extras. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { ExtraRolls } from '../ui/composer/dice-controls.jsx';
import { attachCombatMethods } from '../ui/combat-wiring.js';
import { saveDiceMacro, readDiceMacros } from '../ui/dice-macros.js';
import { diceMacrosSignal } from '../state/ui-signals.js';

const USER = '@me:hs';
const makeUi = () => {
  const ui = /** @type {any} */ ({ widgetManager: { userId: USER }, state: {}, _toast: () => {} });
  attachCombatMethods(ui);
  return ui;
};
const Host = ({ ui }) => h('div', null, ExtraRolls({ ui }));
const deleteButton = (c, formula) => c.querySelector(`[aria-label="Delete macro ${formula}"]`);

beforeEach(() => {
  localStorage.clear();
  diceMacrosSignal.value = [];
});
afterEach(cleanup);

describe('deleting a saved dice macro', () => {
  it('removes that macro from storage and from the list', async () => {
    saveDiceMacro(USER, '1d20+3');
    saveDiceMacro(USER, '2d6');
    const { container, findByRole } = render(h(Host, { ui: makeUi() }));

    fireEvent.click(deleteButton(container, '1d20+3'));

    await findByRole('option', { name: '2d6' });
    expect(readDiceMacros(USER)).toEqual(['2d6']);
    expect(deleteButton(container, '1d20+3')).toBeNull();
    expect(document.activeElement?.tagName).toBe('SUMMARY');
  });

  it('offers nothing to delete while no macro is saved', () => {
    const { container } = render(h(Host, { ui: makeUi() }));
    expect(container.querySelector('.dice-bar__macro-delete')).toBeNull();
  });
});
