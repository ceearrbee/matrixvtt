/**
 * LogPanel renders turn headers and result cards from vtt_action payloads
 * and keeps the old look for entries that have none.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { LogPanel, LOG_WINDOW_SIZE } from '../ui/LogPanel.jsx';
import { logVersionSignal, replyContextSignal } from '../state/ui-signals.js';
import { reactionsSignal } from '../state/signals.js';

const TOKENS = [
  ['ireena', { name: 'Ireena' }],
  ['zombie', { name: 'Zombie' }],
];

function mkUi(entries, { tokens = TOKENS, isGM = true, ...ruleset } = {}) {
  return /** @type {any} */ ({
    activityLog: entries,
    _logSearch: '', _logFilter: 'all',
    widgetManager: { userId: '@me:m', getApi: () => null },
    state: {
      isGM: () => isGM,
      tokens: new Map(tokens),
      characters: new Map(),
      settings: { systemConfig: ruleset },
      sendRoomEvent: async () => {},
    },
  });
}

let n = 0;
function echo(text, action, over = {}) {
  n += 1;
  return {
    kind: 'chat', html: `<b>GM</b>: ${text}`, text, ts: '10:00',
    eventId: `$e${n}`, sender: '@gm:m', threadOf: null,
    isSceneRoot: false, sceneTitle: null, long: false, msgtype: 'm.text', action, ...over,
  };
}
const act = (type, action_id, extra = {}) => ({ v: 1, type, action_id, ...extra });
const turn = (round, token) => echo(`Round ${round}.`, act('turn', `t-${round}-${token}-${n}`, { round, turn_token_id: token }));
const attack = (id, extra = {}) => echo('Ireena hits Zombie', act('attack', id, {
  actor_token_id: 'ireena', target_token_id: 'zombie',
  roll: { total: 17 }, outcome: 'hit', delta: -8, ...extra,
}));
const damage = (id, extra = {}) => echo('Zombie takes 8 damage', act('damage', id, {
  target_token_id: 'zombie', delta: -8, hp: { after: 14, max: 22 }, ...extra,
}));
const plainChat = (text) => echo(text, null);

const headers = (c) => [...c.querySelectorAll('.log-turn-header')].map((e) => e.textContent);
const cards = (c) => [...c.querySelectorAll('.log-result-card')];

beforeEach(() => {
  logVersionSignal.value = 0;
  replyContextSignal.value = null;
  reactionsSignal.value = new Map();
  localStorage.clear();
});
afterEach(cleanup);

describe('turn headers', () => {
  it('shows a header per turn with the round and the combatant name', () => {
    // The log is newest first, the page reads down.
    const ui = mkUi([turn(2, 'ireena'), turn(1, 'zombie')]);
    const { container } = render(h(LogPanel, { ui }));
    expect(headers(container)).toEqual(["Round 1 Zombie's turn", "Round 2 Ireena's turn"]);
  });

  it('puts the header above the entries of its turn', () => {
    const ui = mkUi([attack('a1', { outcome: 'miss', delta: undefined }), turn(1, 'ireena')]);
    const { container } = render(h(LogPanel, { ui }));
    const feed = container.querySelector('.log-panel__feed');
    const order = [...feed.children].map((c) => (c.classList.contains('log-turn-header') ? 'header' : 'card'));
    expect(order).toEqual(['header', 'card']);
  });

  it('is a heading so a screen reader can jump between turns', () => {
    const ui = mkUi([turn(1, 'ireena')]);
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelector('h3.log-turn-header')).not.toBeNull();
  });

  it('does not repeat the turn as a chat line', () => {
    const ui = mkUi([turn(1, 'ireena')]);
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelectorAll('.log-group')).toHaveLength(0);
  });

  it('shows only the round when the token is gone', () => {
    const ui = mkUi([turn(4, 'missing')]);
    const { container } = render(h(LogPanel, { ui }));
    expect(headers(container)).toEqual(['Round 4']);
  });

  it('escapes a token name instead of rendering it', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const ui = mkUi([turn(1, 'bad')], { tokens: [['bad', { name: evil }]] });
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelector('.log-turn-header img')).toBeNull();
    expect(headers(container)[0]).toContain(evil);
  });

  it('keeps one header when a local row and the room echo both exist', () => {
    const localRow = {
      kind: 'combat', html: "Round 2 - <b>Ireena</b>'s turn", text: "Round 2 - Ireena's turn", ts: '10:00',
      eventId: null, sender: null, threadOf: null, isSceneRoot: false, sceneTitle: null, long: false,
      action: act('turn', 'local-1', { round: 2, turn_token_id: 'ireena' }),
    };
    const ui = mkUi([turn(2, 'ireena'), localRow]);
    const { container } = render(h(LogPanel, { ui }));
    expect(headers(container)).toEqual(["Round 2 Ireena's turn"]);
  });

  it('keeps the header from a local row when announcements are off', () => {
    const localRow = {
      kind: 'combat', html: 'x', text: 'x', ts: '10:00', eventId: null, sender: null,
      threadOf: null, isSceneRoot: false, sceneTitle: null, long: false,
      action: act('turn', 'local-1', { round: 1, turn_token_id: 'zombie' }),
    };
    const ui = mkUi([localRow]);
    const { container } = render(h(LogPanel, { ui }));
    expect(headers(container)).toEqual(["Round 1 Zombie's turn"]);
  });
});

describe('result cards', () => {
  it('shows an attack and its damage as one card', () => {
    const ui = mkUi([damage('a1'), attack('a1')]);
    const { container } = render(h(LogPanel, { ui }));
    expect(cards(container)).toHaveLength(1);
    expect(cards(container)[0].querySelector('.log-result-card__text').textContent)
      .toBe('Ireena attacks Zombie: 17, hit, 8 damage, 22 to 14 HP');
  });

  it('uses the ruleset name for the damage track', () => {
    const ui = mkUi([damage('a1'), attack('a1')], {
      harm_model: { type: 'pool', track_key: 'vigor' },
      character_sheet: { sections: [{ kind: 'resource_track', id: 'vigor', label: 'Vigor' }] },
    });
    const { container } = render(h(LogPanel, { ui }));
    expect(cards(container)[0].textContent).toContain('22 to 14 Vigor');
  });

  it('shows no defense even when an old event carried one', () => {
    const ui = mkUi([attack('a1', { roll: { total: 17, vs: 13 } })], { isGM: false });
    const { container } = render(h(LogPanel, { ui }));
    expect(cards(container)[0].textContent).toContain('17, hit');
    expect(cards(container)[0].textContent).not.toContain(' vs ');
  });

  it('shows no hit points when the payload omits them', () => {
    const ui = mkUi([damage('d1', { hp: undefined })]);
    const { container } = render(h(LogPanel, { ui }));
    expect(cards(container)[0].textContent).toContain('Zombie takes 8 damage');
    expect(cards(container)[0].textContent).not.toContain('HP');
  });

  it('shows a miss card', () => {
    const ui = mkUi([attack('m1', { outcome: 'miss', roll: { total: 8 }, delta: undefined })]);
    const { container } = render(h(LogPanel, { ui }));
    expect(cards(container)[0].textContent).toContain('8, miss');
  });

  it('shows a heal card', () => {
    const heal = echo('Zombie regains 5 HP', act('heal', 'h1', { target_token_id: 'zombie', delta: 5, hp: { after: 19, max: 22 } }));
    const { container } = render(h(LogPanel, { ui: mkUi([heal]) }));
    expect(cards(container)[0].textContent).toContain('Zombie regains 5 HP: 14 to 19 HP');
  });

  it('keeps the outcome in words, not only in a style', () => {
    const ui = mkUi([attack('m1', { outcome: 'crit' })]);
    const { container } = render(h(LogPanel, { ui }));
    expect(cards(container)[0].textContent).toContain('critical hit');
  });

  it('escapes token names on a card', () => {
    const evil = '<script>alert(1)</script>';
    const ui = mkUi([attack('a1')], { tokens: [['ireena', { name: evil }], ['zombie', { name: 'Zombie' }]] });
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelector('.log-result-card script')).toBeNull();
    expect(cards(container)[0].textContent).toContain(evil);
  });

  it('falls back to the original message when a token name is unknown', () => {
    const ui = mkUi([attack('a1')], { tokens: [['zombie', { name: 'Zombie' }]] });
    const { container } = render(h(LogPanel, { ui }));
    expect(cards(container)).toHaveLength(0);
    expect(container.textContent).toContain('Ireena hits Zombie');
  });
});

describe('legacy entries', () => {
  it('render as chat groups with no headers or cards', () => {
    const ui = mkUi([plainChat('hello'), plainChat('there')]);
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelectorAll('.log-group').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.log-turn-header')).toHaveLength(0);
    expect(cards(container)).toHaveLength(0);
    expect(container.textContent).toContain('hello');
  });

  it('render an announcement with no payload like any other message', () => {
    const ui = mkUi([echo('Zombie takes 8 damage (14/22 HP).', null)]);
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelectorAll('.log-group')).toHaveLength(1);
    expect(cards(container)).toHaveLength(0);
  });

  it('render a roll announcement as a message', () => {
    const roll = echo('Ireena rolled 1d20: 17', act('roll', 'r1', { roll: { total: 17 } }));
    const { container } = render(h(LogPanel, { ui: mkUi([roll]) }));
    expect(container.textContent).toContain('Ireena rolled 1d20: 17');
  });
});

describe('windowing with turn blocks', () => {
  const longTurn = (count) => {
    // one turn holding `count` plain messages, newest first
    const msgs = Array.from({ length: count }, (_, i) => echo(`m${i}`, null, { sender: `@u${i}:m` }));
    return [...msgs, turn(1, 'ireena')];
  };

  it('shows the header above a block that is only partly loaded', () => {
    const { container } = render(h(LogPanel, { ui: mkUi(longTurn(LOG_WINDOW_SIZE + 10)) }));
    expect(container.querySelectorAll('.log-msg')).toHaveLength(LOG_WINDOW_SIZE);
    expect(headers(container)).toEqual(["Round 1 Ireena's turn"]);
  });

  it('loads the rest of the block behind the same header', () => {
    const { container } = render(h(LogPanel, { ui: mkUi(longTurn(LOG_WINDOW_SIZE + 10)) }));
    fireEvent.click(container.querySelector('[data-log-earlier]'));
    expect(container.querySelectorAll('.log-msg')).toHaveLength(LOG_WINDOW_SIZE + 10);
    expect(headers(container)).toHaveLength(1);
    expect(container.querySelector('[data-log-earlier]')).toBeNull();
  });

  it('offers the count of entries still held back', () => {
    const { container } = render(h(LogPanel, { ui: mkUi(longTurn(LOG_WINDOW_SIZE + 10)) }));
    expect(container.querySelector('[data-log-earlier]').textContent).toBe('Show 10 earlier entries');
  });
});

describe('filter and search', () => {
  const log = () => [damage('d1'), turn(1, 'ireena'), plainChat('talk')];

  it('the combat filter keeps headers and cards and drops chat', () => {
    const ui = mkUi(log());
    ui._logFilter = 'combat';
    const { container } = render(h(LogPanel, { ui }));
    expect(headers(container)).toHaveLength(1);
    expect(cards(container)).toHaveLength(1);
    expect(container.textContent).not.toContain('talk');
  });

  it('the chat filter drops headers and cards', () => {
    const ui = mkUi(log());
    ui._logFilter = 'chat';
    const { container } = render(h(LogPanel, { ui }));
    expect(headers(container)).toHaveLength(0);
    expect(cards(container)).toHaveLength(0);
  });

  it('a search skips turn headers so a match is never filed under the wrong turn', () => {
    const ui = mkUi([echo('goblin ambush', null), turn(2, 'ireena'), turn(1, 'zombie')]);
    ui._logSearch = 'goblin';
    const { container } = render(h(LogPanel, { ui }));
    expect(headers(container)).toHaveLength(0);
    expect(container.textContent).toContain('goblin ambush');
  });
});
