/**
 * The spotlight holds the latest combat result of the current turn. When the
 * turn changes it expires, even when the new turn is a token this viewer
 * cannot see (no turn row is logged for it).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { initiativeSignal } from '../state/signals.js';
import { latestActionSignal } from '../state/ui-signals.js';
import { registerStateEffects } from '../ui/state-effects.js';
import { updateSpotlight } from '../ui/log-spotlight.js';

const order = [
  { id: 'a', name: 'Aria', token_id: 't1' },
  { id: 'g', name: 'Ghoul', token_id: 't2' },
];

function makeUi() {
  return {
    state: {
      loaded: true,
      refreshing: false,
      isGM: () => false,
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      settings: { systemConfig: null, ruleset_slug: 'dnd5e' },
      tokens: new Map([['t1', { visible: true }], ['t2', { visible: false }]]),
      characters: new Map(),
      getCurrentCharacter: () => null,
    },
    _syncDisplayName: vi.fn(),
    _log: vi.fn(),
    _announce: vi.fn(),
    _startTurnTimer: vi.fn(),
    _stopTurnTimer: vi.fn(),
    _isMyCombatTurn: () => false,
    mapRenderer: { panToToken: vi.fn(), scheduleCombatFrame: vi.fn(), cancelCombatFrame: vi.fn() },
  };
}

const turn = (ui, current_index) => {
  ui.state.initiative = { active: true, round: 1, current_index, order };
  initiativeSignal.value = { ...ui.state.initiative };
};

describe('spotlight expiry on a turn change', () => {
  let ui;
  beforeEach(() => {
    ui = makeUi();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    latestActionSignal.value = null;
    registerStateEffects(ui);
    turn(ui, 0);
  });

  it('clears the card when the next combatant is hidden from this viewer', () => {
    latestActionSignal.value = { kind: 'card', actionId: 'a1' };
    ui._log.mockClear();
    turn(ui, 1);
    expect(ui._log).not.toHaveBeenCalled();
    expect(latestActionSignal.value).toBeNull();
  });

  it('keeps the card when the same turn is delivered again', () => {
    latestActionSignal.value = { kind: 'card', actionId: 'a1' };
    initiativeSignal.value = { ...ui.state.initiative };
    expect(latestActionSignal.value).not.toBeNull();
  });

  it.each(['chat', 'dice'])('ends with the next %s entry outside a fight, and stays through it in one', (kind) => {
    latestActionSignal.value = { kind: 'card', actionId: 'a1' };
    updateSpotlight([], { kind });
    expect(latestActionSignal.value).not.toBeNull();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    latestActionSignal.value = { kind: 'card', actionId: 'a1' };
    updateSpotlight([], { kind: 'note' });
    expect(latestActionSignal.value).not.toBeNull();
    updateSpotlight([], { kind });
    expect(latestActionSignal.value).toBeNull();
  });
});
