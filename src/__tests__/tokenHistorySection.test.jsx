/**
 * The "Recent" section on PC and NPC sheets lists the last events that
 * involved the sheet's token, read from the log entries already loaded.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act } from '@testing-library/preact';
import { TokenHistory } from '../ui/TokenHistory.jsx';
import { CharacterSheet } from '../ui/CharacterSheet.jsx';
import { NPCSheet } from '../ui/NPCSheet.jsx';
import {
  selectedCharacterIdSignal, selectedNPCIdSignal, selectedTokenSignal, logVersionSignal,
} from '../state/ui-signals.js';
import {
  charactersSignal, npcsSignal, tokensSignal, settingsSignal,
} from '../state/signals.js';

let n = 0;
function echo(text, action, over = {}) {
  n += 1;
  return {
    kind: 'chat', html: text, text, ts: '10:00', eventId: `$e${n}`, sender: '@gm:m',
    threadOf: null, isSceneRoot: false, sceneTitle: null, long: false, msgtype: 'm.text', action, ...over,
  };
}
const act1 = (type, action_id, extra = {}) => ({ v: 1, type, action_id, ...extra });
const hit = (id, extra = {}) => echo('Ireena hits Zombie', act1('attack', id, {
  actor_token_id: 'ireena', target_token_id: 'zombie',
  roll: { total: 17 }, outcome: 'hit', delta: -8, ...extra,
}));
const damage = (id, extra = {}) => echo('Zombie takes 8 damage', act1('damage', id, {
  target_token_id: 'zombie', delta: -8, hp: { after: 14, max: 22 }, ...extra,
}));

const TOKENS = [
  ['ireena', { id: 'ireena', name: 'Ireena', sheet_id: 'chr-ireena', type: 'pc' }],
  ['zombie', { id: 'zombie', name: 'Zombie', sheet_id: 'npc-zombie', type: 'npc' }],
];

function mkUi(activityLog, { tokens = TOKENS, visibleToPlayer } = {}) {
  const state = {
    tokens: new Map(tokens),
    settings: { systemConfig: { combat: {} } },
    selectedToken: null,
  };
  if (visibleToPlayer) state.isTokenVisibleToPlayer = visibleToPlayer;
  return /** @type {any} */ ({ activityLog, state });
}

const rows = (c) => [...c.querySelectorAll('.token-history__row')];

beforeEach(() => { logVersionSignal.value = 0; n = 0; });
afterEach(cleanup);

describe('TokenHistory', () => {
  it('lists the sentence for each event that involves the token, newest first', () => {
    const ui = mkUi([damage('a2', { delta: -3, hp: { after: 11, max: 22 } }), hit('a1', { delta: undefined })]);
    const { container } = render(h(TokenHistory, { ui, sheetId: 'npc-zombie' }));
    expect(container.querySelector('summary').textContent).toBe('Recent');
    expect(rows(container).map((r) => r.textContent)).toEqual([
      'Zombie takes 3 damage: 14 to 11 HP10:00',
      'Ireena attacks Zombie: 17, hit10:00',
    ]);
  });

  it('finds events from the actor side too', () => {
    const ui = mkUi([hit('a1')]);
    const { container } = render(h(TokenHistory, { ui, sheetId: 'chr-ireena' }));
    expect(rows(container)).toHaveLength(1);
  });

  it('shows at most 10 events', () => {
    const log = Array.from({ length: 14 }, (_, i) => damage(`d${i}`));
    const { container } = render(h(TokenHistory, { ui: mkUi(log), sheetId: 'npc-zombie' }));
    expect(rows(container)).toHaveLength(10);
  });

  it('says older history needs "Load older" when nothing is loaded', () => {
    const { container } = render(h(TokenHistory, { ui: mkUi([]), sheetId: 'npc-zombie' }));
    expect(rows(container)).toHaveLength(0);
    expect(container.querySelector('.token-history__empty').textContent).toContain('Load older');
  });

  it('shows no defense or HP numbers when the payload carries none', () => {
    const ui = mkUi([
      damage('a1', { hp: undefined }),
      hit('a1', { roll: { total: 17 }, delta: undefined }),
    ]);
    const { container } = render(h(TokenHistory, { ui, sheetId: 'npc-zombie' }));
    const text = rows(container).map((r) => r.textContent).join(' ');
    expect(text).toContain('Ireena attacks Zombie: 17, hit, 8 damage');
    expect(text).not.toMatch(/vs|HP|13|22/);
  });

  it('shows the escaped log text as the characters it stands for', () => {
    const row = echo('Bran&#39;s sword &amp; shield', act1('condition', 'c1', { target_token_id: 'zombie' }));
    const { container } = render(h(TokenHistory, { ui: mkUi([row]), sheetId: 'npc-zombie' }));
    expect(rows(container)[0].textContent).toBe("Bran's sword & shield10:00");
  });

  it('renders token names as text, never as markup', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const tokens = [['ireena', { id: 'ireena', name: evil, sheet_id: 'chr-ireena' }], TOKENS[1]];
    const { container } = render(h(TokenHistory, { ui: mkUi([hit('a1')], { tokens }), sheetId: 'npc-zombie' }));
    expect(container.querySelector('img')).toBeNull();
    expect(rows(container)[0].textContent).toContain(evil);
  });

  it('renders nothing when no token carries the sheet', () => {
    const { container } = render(h(TokenHistory, { ui: mkUi([hit('a1')]), sheetId: 'npc-unplaced' }));
    expect(container.innerHTML).toBe('');
  });

  it('renders nothing when the viewer may not see the token', () => {
    const ui = mkUi([hit('a1')], { visibleToPlayer: () => false });
    const { container } = render(h(TokenHistory, { ui, sheetId: 'npc-zombie' }));
    expect(container.innerHTML).toBe('');
  });

  it('updates when a new entry reaches the log', () => {
    const log = [];
    const ui = mkUi(log);
    const { container } = render(h(TokenHistory, { ui, sheetId: 'npc-zombie' }));
    expect(rows(container)).toHaveLength(0);
    act(() => {
      log.unshift(damage('d1'));
      logVersionSignal.value += 1;
    });
    expect(rows(container)).toHaveLength(1);
  });
});

describe('sheets include the Recent section', () => {
  function sheetUi(log) {
    const characters = new Map([['chr-ireena', { id: 'chr-ireena', name: 'Ireena', type: 'pc', attributes: {} }]]);
    const npcs = new Map([['npc-zombie', { id: 'npc-zombie', name: 'Zombie', type: 'npc', attributes: {} }]]);
    const tokens = new Map(TOKENS);
    charactersSignal.value = characters;
    npcsSignal.value = npcs;
    tokensSignal.value = tokens;
    const systemConfig = { character_sheet: { sections: [] }, npc_sheet: { sections: [] }, attributes: [] };
    settingsSignal.value = { systemConfig };
    const state = {
      characters, npcs, tokens, items: new Map(), spells: new Map(),
      settings: { systemConfig },
      initiative: { active: false, order: [] },
      isGM: () => true,
      canEditEntity: () => true,
      hasTokenForSheet: () => true,
      getCurrentCharacter() { return characters.get('chr-ireena'); },
      get selectedNPCId() { return selectedNPCIdSignal.value; },
      get selectedToken() { return selectedTokenSignal.value; },
    };
    return /** @type {any} */ ({
      activityLog: log, state, widgetManager: { userId: '@me:hs' },
      clearSelectedNPC: vi.fn(), placeSheetOnMap: vi.fn(),
    });
  }

  beforeEach(() => {
    selectedCharacterIdSignal.value = 'chr-ireena';
    selectedNPCIdSignal.value = 'npc-zombie';
    selectedTokenSignal.value = null;
  });

  it('PC sheet lists the character token history', () => {
    const { container } = render(h(CharacterSheet, { ui: sheetUi([hit('a1')]) }));
    expect(container.querySelectorAll('.char-sheet .token-history__row')).toHaveLength(1);
  });

  it('NPC sheet lists the NPC token history', () => {
    const { container } = render(h(NPCSheet, { ui: sheetUi([damage('d1')]) }));
    expect(container.querySelectorAll('.npc-sheet .token-history__row')).toHaveLength(1);
  });
});
