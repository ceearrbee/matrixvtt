/** Stepping back a turn returns to the combatant as they left it; spent actions stay spent. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prevTurn } from '../ui/combat/turn-flow.js';

function makeUi() {
  const ui = {
    _toast: vi.fn(),
    state: {
      isGM: () => true,
      settings: {},
      tokens: new Map(),
      initiative: {
        active: true, round: 2, current_index: 1,
        order: [
          { token_id: 'a', name: 'A', action_used: true, bonus_used: true, movement_used: 20 },
          { token_id: 'b', name: 'B', action_used: false },
        ],
      },
      updateInitiative: vi.fn(async (next) => { ui.state.initiative = next; }),
    },
  };
  return ui;
}

beforeEach(() => localStorage.clear());

describe('prevTurn', () => {
  it('keeps the spent actions of the combatant it returns to', async () => {
    const ui = makeUi();
    await prevTurn(ui);
    const saved = ui.state.updateInitiative.mock.calls[0][0];
    expect(saved.current_index).toBe(0);
    expect(saved.order[0]).toMatchObject({ action_used: true, bonus_used: true, movement_used: 20 });
  });
});
