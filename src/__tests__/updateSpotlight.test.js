/**
 * The latest-action spotlight follows live combat results only.
 *
 * A live card sets the signal, a later entry of the same action merges
 * into it, a turn or combat boundary clears it, and plain chat, rolls
 * and every historical entry leave it alone while a fight runs.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateSpotlight } from '../ui/log-spotlight.js';
import { log, loadMoreHistory } from '../ui/log-panel.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { latestActionSignal } from '../state/ui-signals.js';
import { initiativeSignal } from '../state/signals.js';
import { ACTION_TYPES, LOG_KINDS, EVENT_TYPES, VTT_ACTION_FIELD } from '../utils/constants.js';

const ME = '@me:hs';

let n = 0;
function entry(action, over = {}) {
  n += 1;
  return {
    kind: 'chat', html: 'x', text: 'x', ts: '10:00', eventId: `$e${n}`,
    sender: '@gm:hs', action, ...over,
  };
}
const act = (type, action_id, extra = {}) => ({ v: 1, type, action_id, ...extra });
const attack = (id = 'a1') => act('attack', id, {
  actor_token_id: 'ireena', target_token_id: 'zombie', roll: { total: 17 }, outcome: 'hit',
});
const damage = (id = 'a1') => act('damage', id, {
  target_token_id: 'zombie', delta: -8, hp: { after: 14, max: 22 },
});

// The log is newest-first; the helper mirrors what log() does.
function play(actions) {
  const entries = [];
  for (const action of actions) {
    const e = entry(action);
    entries.unshift(e);
    updateSpotlight(entries, e);
  }
}

beforeEach(() => {
  latestActionSignal.value = null;
  initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [] };
});

describe('updateSpotlight', () => {
  it('holds the card for a live attack', () => {
    play([attack()]);
    expect(latestActionSignal.value).toMatchObject({
      kind: 'card', type: ACTION_TYPES.ATTACK, actionId: 'a1', actorId: 'ireena', targetId: 'zombie',
    });
  });

  it('merges the damage of the same action into the card', () => {
    play([attack(), damage()]);
    expect(latestActionSignal.value).toMatchObject({
      type: ACTION_TYPES.ATTACK, delta: -8, hpAfter: 14, hpMax: 22,
    });
    expect(latestActionSignal.value.entries).toHaveLength(2);
  });

  it('replaces the card when a different action arrives', () => {
    play([attack('a1'), attack('a2')]);
    expect(latestActionSignal.value.actionId).toBe('a2');
  });

  it('holds a heal with no attack behind it', () => {
    play([act('heal', 'h1', { target_token_id: 'zombie', delta: 4, hp: { after: 10, max: 22 } })]);
    expect(latestActionSignal.value).toMatchObject({ type: ACTION_TYPES.HEAL, delta: 4 });
  });

  it('ignores plain chat', () => {
    play([attack()]);
    const before = latestActionSignal.value;
    play([null]);
    expect(latestActionSignal.value).toBe(before);
  });

  it('leaves the signal empty when only chat has been logged', () => {
    play([null, null]);
    expect(latestActionSignal.value).toBeNull();
  });

  it('ignores a roll announcement', () => {
    play([attack()]);
    const before = latestActionSignal.value;
    play([act(ACTION_TYPES.ROLL, 'x1')]);
    expect(latestActionSignal.value).toBe(before);
  });

  it.each([
    ACTION_TYPES.TURN, ACTION_TYPES.ROUND, ACTION_TYPES.COMBAT_START, ACTION_TYPES.COMBAT_END,
  ])('clears on %s', (type) => {
    play([attack(), act(type, 'b1', { round: 2 })]);
    expect(latestActionSignal.value).toBeNull();
  });

  it('shows the next result after a turn change', () => {
    play([attack('a1'), act('turn', 't1', { round: 1 }), attack('a2')]);
    expect(latestActionSignal.value.actionId).toBe('a2');
  });
});

describe('log() feeds the spotlight', () => {
  function makeUi(over = {}) {
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      widgetManager: { userId: ME },
      state: {
        isGM: () => false,
        powerLevels: { users: { '@gm:hs': 100 } },
        tokens: new Map(), roomMembers: [], characters: new Map(),
      },
      mapRenderer: { showSpeechBubble: vi.fn() },
      _findTokenForSender: () => null,
      ...over,
    };
    ui._log = (kind, html, opts) => log(ui, kind, html, opts);
    return ui;
  }
  const detail = (action, extra = {}) => ({
    sender: '@gm:hs', body: 'Zombie takes 8 damage.', msgtype: 'm.text', eventId: `$d${++n}`,
    historical: false, vttAction: action, ...extra,
  });

  it('a live announcement sets the spotlight', () => {
    logInboundChat(makeUi(), detail(damage()));
    expect(latestActionSignal.value.actionId).toBe('a1');
  });

  it('a live plain message does not', () => {
    logInboundChat(makeUi(), detail(null));
    expect(latestActionSignal.value).toBeNull();
  });

  it('a redelivered event does not rebuild the card', () => {
    const ui = makeUi();
    const d = detail(damage());
    logInboundChat(ui, d);
    const first = latestActionSignal.value;
    logInboundChat(ui, d);
    expect(latestActionSignal.value).toBe(first);
  });

  it('a historical announcement from the first sync does not set it', () => {
    logInboundChat(makeUi(), detail(damage(), { historical: true }));
    expect(latestActionSignal.value).toBeNull();
  });

  it('a historical turn marker does not clear a live card', () => {
    const ui = makeUi();
    logInboundChat(ui, detail(damage()));
    logInboundChat(ui, detail(act('turn', 't0', { round: 1 }), { historical: true }));
    expect(latestActionSignal.value.actionId).toBe('a1');
  });

  it('a local turn row clears it', () => {
    const ui = makeUi();
    logInboundChat(ui, detail(damage()));
    ui._log(LOG_KINDS.COMBAT, 'Round 2', { action: act('turn', 't2', { round: 2 }) });
    expect(latestActionSignal.value).toBeNull();
  });

  it('a synthesised row with no action leaves it', () => {
    const ui = makeUi();
    logInboundChat(ui, detail(damage()));
    ui._log(LOG_KINDS.COMBAT, 'x');
    expect(latestActionSignal.value.actionId).toBe('a1');
  });

  function backfillUi() {
    const event = (id, action) => ({
      type: EVENT_TYPES.ROOM_MESSAGE,
      event_id: id,
      sender: '@gm:hs',
      content: { msgtype: 'm.text', body: id, [VTT_ACTION_FIELD]: action },
    });
    return makeUi({
      _logLoadingHistory: false,
      widgetManager: {
        userId: ME,
        getApi: () => ({
          getMessages: vi.fn().mockResolvedValue({
            chunk: [event('$old-turn', act('turn', 't9', { round: 1 })), event('$old-hit', damage('old'))],
          }),
          hasMoreHistory: true,
        }),
      },
    });
  }

  it('history backfill does not set it', async () => {
    const ui = backfillUi();
    await loadMoreHistory(ui);
    expect(ui.activityLog.map((e) => e.eventId)).toContain('$old-hit');
    expect(latestActionSignal.value).toBeNull();
  });

  it('history backfill does not replace or clear a live card', async () => {
    const ui = backfillUi();
    logInboundChat(ui, detail(damage('live')));
    await loadMoreHistory(ui);
    expect(ui.activityLog.map((e) => e.eventId)).toContain('$old-turn');
    expect(latestActionSignal.value.actionId).toBe('live');
  });
});
