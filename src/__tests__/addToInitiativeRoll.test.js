/**
 * "Add to initiative" rolls the ruleset's initiative template with the
 * sheet's bonus, the same roll combat start uses.
 */
import { describe, it, expect, vi } from 'vitest';
import { addTokenToInitiative } from '../ui/combat/initiative.js';
import { expandFormula } from '../ui/dice-helpers.js';

function makeUi(template) {
  const roll = vi.fn((formula) => {
    if (formula.includes('??')) throw new Error('Invalid dice formula');
    return { result: 4 };
  });
  return {
    _toast: vi.fn(),
    _getRollFormula: (type) => (type === 'initiative' ? template : '1d20'),
    _expandFormula: (t, ctx) => expandFormula({}, t, ctx),
    diceRoller: { roll },
    state: {
      activeMapId: 'm1',
      tokens: new Map([['t1', { id: 't1', name: 'Goon', sheet_id: 'n1', map_id: 'm1' }]]),
      characters: new Map(),
      npcs: new Map([['n1', { id: 'n1', initiative_bonus: -1 }]]),
      settings: { systemConfig: {} },
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      isGM: () => true,
      updateInitiative: vi.fn().mockResolvedValue(undefined),
    },
  };
}

describe('addTokenToInitiative', () => {
  it('rolls the ruleset initiative template with the sheet bonus', async () => {
    const ui = makeUi('4dF+{bonus}');
    await addTokenToInitiative(ui, 't1');
    expect(ui.diceRoller.roll).toHaveBeenCalledWith('4dF-1');
    expect(ui.state.updateInitiative.mock.calls[0][0].order[0]).toMatchObject({ token_id: 't1', initiative: 4 });
  });

  it('toasts and writes nothing when the template will not roll', async () => {
    const ui = makeUi('??');
    await addTokenToInitiative(ui, 't1');
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('Goon'), 'error');
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
  });
});
