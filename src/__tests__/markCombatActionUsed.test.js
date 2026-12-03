import { describe, it, expect, vi } from 'vitest';
import { markCombatActionUsed } from '../ui/combat/action-economy.js';

function makeUi({ gm = true, currentIndex = 0, myTurn = false } = {}) {
  const ui = {
    state: {
      initiative: {
        active: true,
        current_index: currentIndex,
        order: [
          { token_id: 'tok-a', action_used: false },
          { token_id: 'tok-b', action_used: false },
        ],
      },
      isGM: () => gm,
      updateInitiative: vi.fn(async (next) => { ui.state.initiative = next; }),
    },
    _isMyCombatTurn: () => myTurn,
  };
  return ui;
}

describe('markCombatActionUsed', () => {
  it('sets the attacker flag even when someone else holds the turn', async () => {
    const ui = makeUi({ currentIndex: 0 });
    await markCombatActionUsed(ui, 'tok-b', 'action_used');
    const [a, b] = ui.state.initiative.order;
    expect(b.action_used).toBe(true);
    expect(a.action_used).toBe(false);
  });

  it('leaves a flag that is already set alone', async () => {
    const ui = makeUi();
    ui.state.initiative.order[0].action_used = true;
    await markCombatActionUsed(ui, 'tok-a', 'action_used');
    expect(ui.state.initiative.order[0].action_used).toBe(true);
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
  });

  it('does nothing for a token outside the initiative order', async () => {
    const ui = makeUi();
    await markCombatActionUsed(ui, 'tok-z', 'action_used');
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
  });

  it('does nothing for a player when it is not their turn', async () => {
    const ui = makeUi({ gm: false, myTurn: false });
    await markCombatActionUsed(ui, 'tok-a', 'action_used');
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
  });
});
