import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { rollInitiative } from '../ui/combat/start-combat.js';
import { closeAllOpenModals } from '../ui/modal-host.js';

function makeUi({ active = true } = {}) {
  const tokens = new Map([
    ['t1', { id: 't1', name: 'Hero', map_id: 'm1', sheet_id: 'c1' }],
    ['t2', { id: 't2', name: 'Goblin', map_id: 'm1', sheet_id: 'n1' }],
  ]);
  const initialInit = active
    ? { active: true, round: 3, current_index: 1, order: [{ token_id: 't1', name: 'Hero', initiative: 12 }] }
    : { active: false, round: 0, current_index: 0, order: [] };
  return {
    _toast: vi.fn(),
    _getRollFormula: () => '1d20',
    _expandFormula: (t) => t,
    diceRoller: { roll: vi.fn(() => ({ result: 15, rolls: [15], modifier: 0 })) },
    state: {
      roomMapId: 'm1',
      tokens,
      characters: new Map([['c1', { attributes: { dex: 14 } }]]),
      npcs: new Map([['n1', { attributes: { dex: 12 } }]]),
      settings: { systemConfig: { initiative: { mode: 'static', tie_break_stat: 'dex' } } },
      initiative: initialInit,
      updateInitiative: vi.fn().mockResolvedValue(undefined),
    },
  };
}

describe('Item 3F: confirm before restarting active combat on rollInitiative', () => {
  afterEach(() => { closeAllOpenModals(); });

  it('prompts for confirmation when combat is already active and cancels cleanly', async () => {
    const ui = makeUi({ active: true });
    const pending = rollInitiative(ui, 'static');

    const modal = document.querySelector('#confirm-modal');
    expect(modal).not.toBeNull();
    expect(modal.textContent).toMatch(/combat is already active|restart combat/i);
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();

    const cancelBtn = /** @type {HTMLButtonElement} */ (modal.querySelector('[data-cancel]'));
    fireEvent.click(cancelBtn);
    await pending;

    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
  });

  it('restarts combat when the GM confirms the restart dialog', async () => {
    const ui = makeUi({ active: true });
    const pending = rollInitiative(ui, 'static');

    const confirmBtn = /** @type {HTMLButtonElement} */ (document.querySelector('#confirm-modal [data-confirm]'));
    expect(confirmBtn).not.toBeNull();
    fireEvent.click(confirmBtn);
    await pending;

    expect(ui.state.updateInitiative).toHaveBeenCalledOnce();
    expect(ui.state.updateInitiative.mock.calls[0][0].round).toBe(1);
  });

  it('does not prompt when combat is not active', async () => {
    const ui = makeUi({ active: false });
    await rollInitiative(ui, 'static');
    expect(document.querySelector('#confirm-modal')).toBeNull();
    expect(ui.state.updateInitiative).toHaveBeenCalledOnce();
  });
});
