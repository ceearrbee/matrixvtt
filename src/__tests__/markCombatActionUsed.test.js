import { describe, it, expect, vi } from 'vitest';
import { markCombatActionUsed, resetCombatantActions, toggleCombatAction } from '../ui/combat/action-economy.js';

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

  it('counts down the attacks one action holds', async () => {
    const ui = makeUi();
    const me = () => ui.state.initiative.order[0];
    await markCombatActionUsed(ui, 'tok-a', 'action_used', 2);
    expect(me()).toMatchObject({ action_used: true, action_used_left: 1 });
    await markCombatActionUsed(ui, 'tok-a', 'action_used');
    expect(me().action_used_left).toBe(1);
    await markCombatActionUsed(ui, 'tok-a', 'action_used', 2);
    expect(me().action_used_left).toBe(0);
    await markCombatActionUsed(ui, 'tok-a', 'action_used', 2);
    expect(ui.state.updateInitiative).toHaveBeenCalledTimes(2);
  });

  it('forgets open attacks with a press on the action or a new turn', async () => {
    const ui = makeUi();
    ui.state.settings = {};
    await markCombatActionUsed(ui, 'tok-a', 'action_used', 2);
    await toggleCombatAction(ui, 'action_used');
    expect(ui.state.initiative.order[0]).toEqual({ token_id: 'tok-a', action_used: false });
    const entry = { action_used: true, action_used_left: 1 };
    resetCombatantActions(ui, entry);
    expect(entry).not.toHaveProperty('action_used_left');
  });

  it('does nothing when the ruleset has no such slot, so the write is never refused', async () => {
    const ui = makeUi();
    ui.state.settings = { systemConfig: { action_economy: [] } };
    await markCombatActionUsed(ui, 'tok-a', 'action_used');
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
    ui.state.settings = { systemConfig: { action_economy: [{ key: 'turn_used', label: 'T', title: 'Turn' }] } };
    await markCombatActionUsed(ui, 'tok-a', 'action_used');
    await markCombatActionUsed(ui, 'tok-a', 'turn_used');
    expect(ui.state.updateInitiative).toHaveBeenCalledTimes(1);
    expect(ui.state.initiative.order[0]).toMatchObject({ action_used: false, turn_used: true });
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
