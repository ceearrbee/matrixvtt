/** A check uses up the waiting bonuses of the character it was rolled for, whoever is selected. */
import { describe, it, expect, vi } from 'vitest';
import { rollAttributeCheck } from '../ui/dice-helpers.js';
import { DiceRoller } from '../dice-roller.js';

describe('rollAttributeCheck', () => {
  it('spends the bonuses of the given character, not the selected one', () => {
    const selected = { id: 'c-2', pending_modifiers: [{ value: 9, source: 'Other' }] };
    const roller = { id: 'c-1', pending_modifiers: [{ value: 2, source: 'High ground' }] };
    const ui = /** @type {any} */ ({
      state: { getCurrentCharacter: () => selected, settings: { systemConfig: { rolls: { attribute: '4dF+{bonus}' } } } },
      diceRoller: new DiceRoller(), patchEntity: vi.fn(), _calcModifier: () => null,
    });
    rollAttributeCheck(ui, 'Careful', 0, roller);
    expect(ui.patchEntity).toHaveBeenCalledExactlyOnceWith('c-1', { pending_modifiers: [] });
    expect(ui._lastRolledFormula).toBe('4dF+2');
  });
});
