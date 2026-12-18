/** Stepping back a turn gives back the conditions that expired when that turn ended. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { nextTurn, prevTurn } from '../ui/combat/turn-flow.js';
import { canWriteInitiative } from '../state/reader.js';

const STUN = { duration_rounds: 1 };

function makeUi() {
  const ui = {
    _toast: vi.fn(),
    _isMyCombatTurn: () => true,
    chat: null,
    state: {
      isGM: () => true,
      settings: {},
      tokens: new Map([
        ['a', { id: 'a', conditions: ['stunned', 'prone'], condition_durations: { stunned: STUN } }],
        ['b', { id: 'b', conditions: [] }],
      ]),
      initiative: {
        active: true, round: 1, current_index: 0,
        order: [{ token_id: 'a', name: 'A' }, { token_id: 'b', name: 'B' }],
      },
      updateToken: vi.fn(async (id, token) => { ui.state.tokens.set(id, token); }),
      updateInitiative: vi.fn(async (next) => { ui.state.initiative = next; }),
    },
  };
  return ui;
}

beforeEach(() => localStorage.clear());

describe('prevTurn and expired conditions', () => {
  it('puts back the condition that expired when the turn advanced', async () => {
    const ui = makeUi();
    await nextTurn(ui);
    expect(ui.state.tokens.get('a').conditions).toEqual(['prone']);

    await prevTurn(ui);
    const a = ui.state.tokens.get('a');
    expect(a.conditions).toEqual(['prone', 'stunned']);
    expect(a.condition_durations).toEqual({ stunned: STUN });
    expect(ui.state.initiative.current_index).toBe(0);
  });

  it('keeps a condition the GM added after the advance', async () => {
    const ui = makeUi();
    await nextTurn(ui);
    ui.state.tokens.set('a', { ...ui.state.tokens.get('a'), conditions: ['prone', 'blinded'] });
    await prevTurn(ui);
    expect(ui.state.tokens.get('a').conditions).toEqual(['prone', 'blinded', 'stunned']);
  });

  it('restores nothing twice', async () => {
    const ui = makeUi();
    await nextTurn(ui);
    await prevTurn(ui);
    expect(ui.state.initiative.expired_conditions).toBeUndefined();
    ui.state.updateToken.mockClear();
    await prevTurn(ui);
    expect(ui.state.updateToken).not.toHaveBeenCalled();
  });

  it('forgets an earlier advance when a later one expires nothing', async () => {
    const ui = makeUi();
    await nextTurn(ui);
    await nextTurn(ui);
    expect(ui.state.initiative.expired_conditions).toBeUndefined();
  });

  it('ignores a record that belongs to another combatant', async () => {
    const ui = makeUi();
    ui.state.initiative = {
      ...ui.state.initiative, current_index: 0,
      expired_conditions: { token_id: 'a', conditions: { stunned: STUN } },
    };
    await prevTurn(ui);
    expect(ui.state.updateToken).not.toHaveBeenCalled();
  });
});

describe('a player ending their own turn', () => {
  it('may record the conditions that expired', () => {
    const sm = {
      powerLevels: { users: {}, users_default: 0 },
      widgetManager: { userId: '@me:x' },
      settings: { systemConfig: {} },
      tokens: new Map([['a', { id: 'a', owner_user_id: '@me:x' }]]),
    };
    const prev = {
      active: true, round: 1, current_index: 0,
      order: [{ id: 'e1', token_id: 'a' }, { id: 'e2', token_id: 'b' }],
    };
    const next = {
      ...prev, current_index: 1,
      expired_conditions: { token_id: 'a', conditions: { stunned: STUN } },
    };
    expect(canWriteInitiative(sm, prev, next)).toBe(true);
  });
});
