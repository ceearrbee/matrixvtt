/**
 * The local turn row logged from shared state carries a turn payload, so the
 * log can use it as a turn header when no announcement arrives and drop it
 * when the room echo does.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initiativeSignal } from '../state/signals.js';
import { registerStateEffects } from '../ui/state-effects.js';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { ACTION_TYPES } from '../utils/constants.js';
import { log } from '../ui/log-panel.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { buildLogItems } from '../ui/log-grouping.js';
import { mergeActionCards } from '../ui/log-action-cards.js';
import { groupByTurn } from '../ui/log-turns.js';

function makeUi() {
  return {
    state: {
      loaded: true,
      refreshing: false,
      isGM: () => true,
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      settings: { systemConfig: null },
      tokens: new Map(),
      characters: new Map(),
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

describe('local turn row payload', () => {
  let ui;
  let dispose;
  beforeEach(() => {
    ui = makeUi();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    dispose = registerStateEffects(ui);
  });
  afterEach(() => dispose());

  function startTurn(round, entry) {
    ui.state.initiative = { active: true, round, current_index: 0, order: [entry] };
    initiativeSignal.value = { ...ui.state.initiative };
  }

  it('passes a valid turn payload with the round and token', () => {
    startTurn(2, { id: 'c1', name: 'Aria', token_id: 't1' });
    const opts = ui._log.mock.calls[0][2];
    const action = parseVttAction(opts.action);
    expect(action).toMatchObject({ type: ACTION_TYPES.TURN, round: 2, turn_token_id: 't1' });
  });

  it('leaves the token out for a combatant with none', () => {
    startTurn(1, { id: 'c1', name: 'Aria' });
    const action = parseVttAction(ui._log.mock.calls[0][2].action);
    expect(action).not.toBeNull();
    expect(action).not.toHaveProperty('turn_token_id');
  });

  it('gives each turn its own action_id', () => {
    startTurn(1, { id: 'c1', name: 'Aria', token_id: 't1' });
    startTurn(2, { id: 'c1', name: 'Aria', token_id: 't1' });
    const [a, b] = ui._log.mock.calls.map((call) => call[2].action.action_id);
    expect(a).not.toBe(b);
  });

  it('keeps the readable text for the plain fallback', () => {
    startTurn(1, { id: 'c1', name: 'Aria', token_id: 't1' });
    expect(ui._log.mock.calls[0][1]).toContain('Round 1');
  });
});

describe('turn header after the room echo', () => {
  const entry = { id: 'c1', name: 'Aria', token_id: 't1' };
  const echo = {
    sender: '@gm:hs', body: "**Round 2.** Aria's turn.", msgtype: 'm.text', eventId: '$turn1',
    historical: false, vttAction: { v: 1, type: 'turn', action_id: 'room-1', round: 2, turn_token_id: 't1' },
  };

  function makeLoggingUi() {
    const ui = makeUi();
    ui.activityLog = [];
    ui._seenLogEventIds = new Set();
    ui.widgetManager = { userId: '@me:hs' };
    ui.state.roomMembers = [];
    ui.state.tokens = new Map([['t1', { name: 'Aria' }]]);
    ui._findTokenForSender = () => null;
    ui._log = (kind, html, opts) => log(ui, kind, html, opts);
    return ui;
  }
  const headers = (ui) => groupByTurn(mergeActionCards(buildLogItems(ui.activityLog, 'all', '').items))
    .filter((b) => b.hasHeader);

  function changeTurn(ui) {
    ui.state.initiative = { active: true, round: 2, current_index: 0, order: [entry] };
    initiativeSignal.value = { ...ui.state.initiative };
  }

  let dispose;
  beforeEach(() => {
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
  });
  afterEach(() => dispose());

  it('a client that gets the state change and the echo shows one header', () => {
    const ui = makeLoggingUi();
    dispose = registerStateEffects(ui);
    changeTurn(ui);
    logInboundChat(ui, echo);
    expect(ui.activityLog).toHaveLength(2);
    expect(headers(ui)).toHaveLength(1);
  });

  it('the echo arriving first gives the same single header', () => {
    const ui = makeLoggingUi();
    dispose = registerStateEffects(ui);
    logInboundChat(ui, echo);
    changeTurn(ui);
    expect(ui.activityLog).toHaveLength(2);
    expect(headers(ui)).toHaveLength(1);
  });

  it('with announcements off the local row is the header', () => {
    const ui = makeLoggingUi();
    dispose = registerStateEffects(ui);
    changeTurn(ui);
    expect(ui.activityLog).toHaveLength(1);
    expect(headers(ui)).toHaveLength(1);
    expect(headers(ui)[0]).toMatchObject({ round: 2, turnTokenId: 't1' });
  });
});
