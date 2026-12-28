import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  MouseSensor: {}, TouchSensor: {},
  closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  horizontalListSortingStrategy: vi.fn(),
}));

import { CombatInitiativeStrip } from '../ui/CombatInitiativeStrip.jsx';
import { CombatTab } from '../ui/CombatTab.jsx';
import { rollInitiative, rollMyInitiative } from '../ui/combat/start-combat.js';
import { nextTurn, setTurn } from '../ui/combat/turn-flow.js';
import { addTokenToInitiative } from '../ui/combat/initiative.js';
import { announceInitiativeOrder, announceDamage, announceHeal } from '../chat/announcements.js';
import { handleDamage, handleHeal } from '../ui/state-updater.js';
import { registerStateEffects } from '../ui/state-effects.js';
import { initiativeSignal, tokensSignal, fogSignal, activeMapIdSignal } from '../state/signals.js';
import { isTokenVisibleToPlayer, isTokenHiddenFromPlayers, isTokenAnnounceable, isInPlayerFog, revealedSetOf } from '../state/reader.js';
import { setCombatSetting } from '../utils/combat-settings.js';
import dnd5e from '../content/rulesets/dnd5e.json';

function makeCombatUi({ isGM = false, currentIndex = 0, fogMode = null, revealed = [] } = {}) {
  const tokens = new Map([
    ['t-pc', { id: 't-pc', name: 'Aria', color: '#185FA5', visible: true, col: 1, row: 1, owner_user_id: '@p1:m', hp_current: 20, hp_max: 20 }],
    ['t-hid', { id: 't-hid', name: 'Assassin', color: '#993C1D', visible: false, col: 1, row: 1, hp_current: 30, hp_max: 30, ac: 16 }],
    ['t-fog', { id: 't-fog', name: 'Lurker', color: '#666', visible: true, col: 5, row: 5, hp_current: 15, hp_max: 15, ac: 14 }],
  ]);
  const order = [
    { id: 'e-hid', token_id: 't-hid', name: 'Assassin', hp_current: 30, hp_max: 30, initiative: 20 },
    { id: 'e-pc', token_id: 't-pc', name: 'Aria', hp_current: 20, hp_max: 20, initiative: 15 },
    { id: 'e-fog', token_id: 't-fog', name: 'Lurker', hp_current: 15, hp_max: 15, initiative: 10 },
  ];
  const revealedSet = fogMode === 'hidden' ? new Set(revealed) : null;
  const state = {
    loaded: true,
    refreshing: false,
    isGM: () => isGM,
    fog: { mode: fogMode, revealed },
    tokens,
    characters: new Map(),
    npcs: new Map(),
    settings: { systemConfig: dnd5e },
    initiative: { active: true, round: 1, current_index: currentIndex, order },
    isTokenVisibleToPlayer: (token, set = revealedSet) => {
      if (!token || isGM || token.owner_user_id === '@p1:m') return true;
      if (token.visible === false) return false;
      if (fogMode !== 'hidden') return true;
      return (set || new Set()).has(`${token.col},${token.row}`);
    },
    widgetManager: { userId: '@p1:m' },
  };
  return {
    state,
    _isMyCombatTurn: () => false,
    _log: vi.fn(),
    _announce: vi.fn(),
    _startTurnTimer: vi.fn(),
    _stopTurnTimer: vi.fn(),
    _syncDisplayName: vi.fn(),
    _toast: vi.fn(),
    nextTurn: vi.fn(),
    reorderInitiative: vi.fn(),
    mapRenderer: { panToToken: vi.fn(), scheduleCombatFrame: vi.fn(), cancelCombatFrame: vi.fn() },
  };
}

describe('Item 3A: hidden tokens excluded from player initiative views, announcements, and pan', () => {
  beforeEach(() => {
    localStorage.clear();
    setCombatSetting('auto_announce_round', true);
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    tokensSignal.value = new Map();
    fogSignal.value = new Map([['m1', { mode: 'visible', revealed: [] }]]);
  });

  afterEach(() => {
    cleanup();
    fogSignal.value = new Map();
  });

  it('CombatInitiativeStrip excludes hidden and fog-unrevealed tokens for players but shows them for GM', () => {
    const playerUi = makeCombatUi({ isGM: false, fogMode: 'hidden', revealed: ['1,1'] });
    initiativeSignal.value = playerUi.state.initiative;
    tokensSignal.value = playerUi.state.tokens;
    const { container } = render(h(CombatInitiativeStrip, { ui: playerUi }));
    expect(container.textContent).toContain('Aria');
    expect(container.textContent).not.toContain('Assassin');
    expect(container.textContent).not.toContain('Lurker');
    cleanup();

    const gmUi = makeCombatUi({ isGM: true, fogMode: 'hidden', revealed: ['1,1'] });
    const gmRender = render(h(CombatInitiativeStrip, { ui: gmUi }));
    expect(gmRender.container.textContent).toContain('Aria');
    expect(gmRender.container.textContent).toContain('Assassin');
    expect(gmRender.container.textContent).toContain('Lurker');
  });

  it('CombatTab excludes hidden and fog-unrevealed tokens from CurrentCard and turn order for players', () => {
    const playerUi = makeCombatUi({ isGM: false, currentIndex: 0, fogMode: 'hidden', revealed: ['1,1'] });
    initiativeSignal.value = playerUi.state.initiative;
    tokensSignal.value = playerUi.state.tokens;
    const { container } = render(h(CombatTab, { ui: playerUi }));
    expect(container.textContent).toContain('Aria');
    expect(container.textContent).not.toContain('Assassin');
    expect(container.textContent).not.toContain('Lurker');
    expect(container.textContent).not.toContain('AC 16');
  });

  it('start-combat excludes hidden tokens from announceInitiativeOrder and skips order announcement when all hidden', async () => {
    const tokens = new Map([
      ['t1', { id: 't1', name: 'Hero', map_id: 'm1', visible: true, sheet_id: 'c1' }],
      ['t2', { id: 't2', name: 'Stalker', map_id: 'm1', visible: false, sheet_id: 'n1' }],
    ]);
    const ui = {
      state: {
        roomMapId: 'm1',
        tokens,
        characters: new Map([['c1', { attributes: { dex: 10 } }]]),
        npcs: new Map([['n1', { attributes: { dex: 20 } }]]),
        settings: { systemConfig: { initiative: { mode: 'static', tie_break_stat: 'dex' } } },
        updateInitiative: vi.fn(async () => {}),
      },
      chat: {
        announceInitiativeOrder: vi.fn(async () => {}),
        announceCombat: vi.fn(async () => {}),
      },
      _toast: vi.fn(),
    };

    await rollInitiative(ui, 'static');
    expect(ui.chat.announceInitiativeOrder).toHaveBeenCalledTimes(1);
    const announcedOrder = ui.chat.announceInitiativeOrder.mock.calls[0][0];
    expect(announcedOrder.map((e) => e.name)).toEqual(['Hero']);
    expect(ui.chat.announceCombat.mock.calls[0][0]).not.toContain('Stalker');

    // Now make all tokens hidden
    tokens.get('t1').visible = false;
    ui.chat.announceInitiativeOrder.mockClear();
    ui.chat.announceCombat.mockClear();
    await rollInitiative(ui, 'static');
    expect(ui.chat.announceInitiativeOrder).not.toHaveBeenCalled();
    expect(ui.chat.announceCombat.mock.calls[0][0]).not.toContain('Hero');
    expect(ui.chat.announceCombat.mock.calls[0][0]).not.toContain('Stalker');
  });

  it('announceInitiativeOrder filters hidden tokens and skips sending if all entries in non-empty order are hidden', async () => {
    const tokens = new Map([
      ['t1', { id: 't1', name: 'Hero', visible: true }],
      ['t2', { id: 't2', name: 'Shadow', visible: false }],
    ]);
    const chat = {
      state: { settings: { performance: { enable_chat_announcements: true } }, tokens },
      announcements: { combat: true },
      _send: vi.fn(async () => {}),
    };
    await announceInitiativeOrder(chat, [
      { token_id: 't1', name: 'Hero', initiative: 15 },
      { token_id: 't2', name: 'Shadow', initiative: 20 },
    ]);
    expect(chat._send).toHaveBeenCalledTimes(1);
    expect(chat._send.mock.calls[0][0]).toContain('Hero');
    expect(chat._send.mock.calls[0][0]).not.toContain('Shadow');

    chat._send.mockClear();
    await announceInitiativeOrder(chat, [{ token_id: 't2', name: 'Shadow', initiative: 20 }]);
    expect(chat._send).not.toHaveBeenCalled();
  });

  it('nextTurn and setTurn skip announceTurn when incoming token is hidden', async () => {
    const tokens = new Map([
      ['t1', { id: 't1', name: 'Hero', visible: true }],
      ['t2', { id: 't2', name: 'Ghost', visible: false }],
    ]);
    const ui = {
      _toast: vi.fn(),
      _isMyCombatTurn: () => true,
      chat: { announceTurn: vi.fn(async () => {}) },
      state: {
        isGM: () => true,
        settings: {},
        tokens,
        initiative: {
          active: true, round: 1, current_index: 0,
          order: [{ token_id: 't1', name: 'Hero' }, { token_id: 't2', name: 'Ghost' }],
        },
        updateInitiative: vi.fn(async (next) => { ui.state.initiative = next; }),
      },
    };
    await nextTurn(ui);
    expect(ui.chat.announceTurn).not.toHaveBeenCalled();

    await setTurn(ui, 1);
    expect(ui.chat.announceTurn).not.toHaveBeenCalled();

    await setTurn(ui, 0);
    expect(ui.chat.announceTurn).toHaveBeenCalledWith(1, 'Hero', 't1');
  });

  it('_initiativeEffect skips _log, _announce, and panToToken for players when current token is not visible', () => {
    const ui = makeCombatUi({ isGM: false, currentIndex: 0, fogMode: 'hidden', revealed: ['1,1'] });
    ui.state.initiative = { active: false, round: 0, current_index: 0, order: [] };
    initiativeSignal.value = { ...ui.state.initiative };
    const dispose = registerStateEffects(ui);

    // Activate combat with hidden token at index 0
    ui.state.initiative = {
      active: true, round: 1, current_index: 0,
      order: [
        { id: 'e-hid', token_id: 't-hid', name: 'Assassin' },
        { id: 'e-pc', token_id: 't-pc', name: 'Aria' },
      ],
    };
    initiativeSignal.value = { ...ui.state.initiative };
    expect(ui._log).not.toHaveBeenCalled();
    expect(ui._announce).not.toHaveBeenCalled();
    expect(ui.mapRenderer.panToToken).not.toHaveBeenCalled();

    // Advance to visible token at index 1
    ui.state.initiative = { ...ui.state.initiative, current_index: 1 };
    initiativeSignal.value = { ...ui.state.initiative };
    expect(ui._log).toHaveBeenCalledTimes(1);
    expect(ui._announce).toHaveBeenCalledTimes(1);
    expect(ui.mapRenderer.panToToken).toHaveBeenCalledWith('t-pc', { onlyIfHidden: true });
    dispose();
  });

  it('treats initiative entries whose token was stripped from player state.tokens as hidden', () => {
    const playerUi = makeCombatUi({ isGM: false, currentIndex: 0 });
    playerUi.state.tokens.delete('t-hid');
    initiativeSignal.value = playerUi.state.initiative;
    tokensSignal.value = playerUi.state.tokens;

    const strip = render(h(CombatInitiativeStrip, { ui: playerUi }));
    expect(strip.container.textContent).toContain('Aria');
    expect(strip.container.textContent).not.toContain('Assassin');
    cleanup();

    const tab = render(h(CombatTab, { ui: playerUi }));
    expect(tab.container.textContent).toContain('Aria');
    expect(tab.container.textContent).not.toContain('Assassin');
    cleanup();

    playerUi.state.initiative = { active: false, round: 0, current_index: 0, order: [] };
    initiativeSignal.value = { ...playerUi.state.initiative };
    const dispose = registerStateEffects(playerUi);
    playerUi.state.initiative = {
      active: true, round: 1, current_index: 0,
      order: [{ id: 'e-hid', token_id: 't-hid', name: 'Assassin' }],
    };
    initiativeSignal.value = { ...playerUi.state.initiative };
    expect(playerUi._log).not.toHaveBeenCalled();
    expect(playerUi._announce).not.toHaveBeenCalled();
    dispose();
  });
});

describe('fog is read from the map the token stands on', () => {
  const player = { widgetManager: { userId: '@p1:m' }, powerLevels: { users: { '@gm:m': 100 } }, fog: { mode: 'hidden', revealed: [] } };
  const gm = { ...player, widgetManager: { userId: '@gm:m' } };
  const at = (map_id, extra = {}) => ({ id: 't', name: 'Lurker', map_id, col: 3, row: 3, ...extra });

  beforeEach(() => {
    activeMapIdSignal.value = null;
    fogSignal.value = new Map([
      ['open', { mode: 'visible', revealed: [] }],
      ['dark', { mode: 'hidden', revealed: ['3,3'] }],
      ['cold', { mode: 'hidden', revealed: [] }],
    ]);
  });
  afterEach(() => {
    cleanup();
    fogSignal.value = new Map();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    tokensSignal.value = new Map();
  });

  it('shows a token on a map with fog off while no map is open', () => {
    expect(isTokenVisibleToPlayer(player, at('open'))).toBe(true);
  });

  it('hides a token in the fog of its own map and shows one on a revealed cell', () => {
    expect(isTokenVisibleToPlayer(player, at('cold'))).toBe(false);
    expect(isTokenVisibleToPlayer(player, at('dark'))).toBe(true);
    expect(isTokenVisibleToPlayer(player, at('dark', { col: 4 }))).toBe(false);
  });

  it('takes a prebuilt revealed set for the open map', () => {
    expect(isTokenVisibleToPlayer(player, at('cold'), new Set(['3,3']))).toBe(true);
  });

  it('builds one revealed Set per array and a new one when the array is replaced', () => {
    const revealed = ['3,3'];
    expect(revealedSetOf({ revealed })).toBe(revealedSetOf({ revealed }));
    expect(revealedSetOf({ revealed: [...revealed] })).not.toBe(revealedSetOf({ revealed }));
    expect(revealedSetOf({}).size).toBe(0);
    fogSignal.value = new Map([['dark', { mode: 'hidden', revealed: ['4,4'] }]]);
    expect(isInPlayerFog('dark', 3, 3)).toBe(true);
    expect(isInPlayerFog('dark', 4, 4)).toBe(false);
  });

  it('has no fog to hide a token that is on no map, and always hides a hidden one', () => {
    expect(isTokenVisibleToPlayer(player, at(undefined))).toBe(true);
    expect(isTokenVisibleToPlayer(player, at('open', { visible: false }))).toBe(false);
  });

  it('isTokenHiddenFromPlayers has no GM or owner exception', () => {
    expect(isTokenHiddenFromPlayers(at('cold'))).toBe(true);
    expect(isTokenVisibleToPlayer(gm, at('cold'))).toBe(true);
    expect(isTokenVisibleToPlayer(player, at('cold', { owner_user_id: '@p1:m' }))).toBe(true);
    expect(isTokenHiddenFromPlayers(at('cold', { owner_user_id: '@p1:m' }))).toBe(true);
  });

  it('keeps foes in a player strip when no map is open, and drops those in fog', () => {
    const ui = makeCombatUi({ isGM: false });
    const tokens = new Map([
      ['t-pc', { id: 't-pc', name: 'Aria', map_id: 'open', owner_user_id: '@p1:m', col: 0, row: 0 }],
      ['t-foe', { id: 't-foe', name: 'Goblin', map_id: 'open', col: 5, row: 5 }],
      ['t-dark', { id: 't-dark', name: 'Lurker', map_id: 'cold', col: 5, row: 5 }],
    ]);
    ui.state.tokens = tokens;
    ui.state.isTokenVisibleToPlayer = (t, set) => isTokenVisibleToPlayer(player, t, set);
    ui.state.initiative = { active: true, round: 1, current_index: 0, order: [
      { id: 'e1', token_id: 't-pc', name: 'Aria', initiative: 15 },
      { id: 'e2', token_id: 't-foe', name: 'Goblin', initiative: 12 },
      { id: 'e3', token_id: 't-dark', name: 'Lurker', initiative: 9 },
    ] };
    initiativeSignal.value = ui.state.initiative;
    tokensSignal.value = tokens;
    const { container } = render(h(CombatInitiativeStrip, { ui }));
    expect(container.textContent).toContain('Aria');
    expect(container.textContent).toContain('Goblin');
    expect(container.textContent).not.toContain('Lurker');
  });
});

describe('chat names only what players can see', () => {
  const gm = { widgetManager: { userId: '@gm:m' }, powerLevels: { users: { '@gm:m': 100 } } };
  const at = (map_id, extra = {}) => ({ id: 't', name: 'Lurker', map_id, col: 3, row: 3, ...extra });
  const rolls = { _getRollFormula: () => '1d20', _expandFormula: (f) => f, diceRoller: { roll: () => ({ result: 12 }) } };

  beforeEach(() => {
    activeMapIdSignal.value = 'cold';
    fogSignal.value = new Map([
      ['cold', { mode: 'hidden', revealed: [] }],
      ['open', { mode: 'visible', revealed: [] }],
    ]);
  });
  afterEach(() => { fogSignal.value = new Map(); activeMapIdSignal.value = null; });

  it('is true for a token in plain sight', () => {
    expect(isTokenAnnounceable(gm, at('open'))).toBe(true);
  });

  it('is true for a missing token on a GM client, false on a player client', () => {
    const player = { widgetManager: { userId: '@p1:m' }, powerLevels: gm.powerLevels };
    expect(isTokenAnnounceable(gm, undefined)).toBe(true);
    expect(isTokenAnnounceable(player, undefined)).toBe(false);
  });

  it('a player ending a turn onto a token their client never received names nobody', async () => {
    const player = { widgetManager: { userId: '@p1:m' }, powerLevels: gm.powerLevels };
    const tokens = new Map([['t1', { id: 't1', name: 'Hero', map_id: 'open', owner_user_id: '@p1:m' }]]);
    const ui = {
      _toast: vi.fn(), _isMyCombatTurn: () => true,
      chat: { announceTurn: vi.fn(async () => {}) },
      state: {
        ...player, isGM: () => false, settings: {}, tokens,
        initiative: { active: true, round: 1, current_index: 0, order: [{ token_id: 't1', name: 'Hero' }, { token_id: 'hidden', name: 'Assassin' }] },
        updateInitiative: vi.fn(async (next) => { ui.state.initiative = next; }),
      },
    };
    await nextTurn(ui);
    expect(ui.chat.announceTurn).not.toHaveBeenCalled();
  });

  it('is false for a GM monster in fog or hidden, whoever sends the message', () => {
    expect(isTokenAnnounceable(gm, at('cold'))).toBe(false);
    expect(isTokenAnnounceable(gm, at('open', { visible: false }))).toBe(false);
    expect(isTokenAnnounceable(gm, at('cold', { owner_user_id: '@gm:m' }))).toBe(false);
  });

  it('is true for a player-owned token in fog, false when it is hidden', () => {
    expect(isTokenAnnounceable(gm, at('cold', { owner_user_id: '@p1:m' }))).toBe(true);
    expect(isTokenAnnounceable(gm, at('cold', { owner_user_id: '@p1:m', visible: false }))).toBe(false);
  });

  it('keeps a monster in fog out of the order list and the first-turn line', async () => {
    const tokens = new Map([
      ['t1', { id: 't1', name: 'Hero', map_id: 'cold', col: 0, row: 0, owner_user_id: '@p1:m', sheet_id: 'c1' }],
      ['t2', { id: 't2', name: 'Stalker', map_id: 'cold', col: 4, row: 4, sheet_id: 'n1' }],
    ]);
    const ui = {
      state: {
        roomMapId: 'cold', tokens, powerLevels: gm.powerLevels, widgetManager: gm.widgetManager,
        characters: new Map([['c1', { attributes: { dex: 10 } }]]),
        npcs: new Map([['n1', { attributes: { dex: 20 } }]]),
        settings: { systemConfig: { initiative: { mode: 'static', tie_break_stat: 'dex' } } },
        updateInitiative: vi.fn(async () => {}),
      },
      chat: { announceInitiativeOrder: vi.fn(async () => {}), announceCombat: vi.fn(async () => {}) },
      _toast: vi.fn(),
    };
    await rollInitiative(ui, 'static');
    expect(ui.chat.announceInitiativeOrder.mock.calls[0][0].map((e) => e.name)).toEqual(['Hero']);
    expect(ui.chat.announceCombat.mock.calls[0][0]).not.toContain('Stalker');
  });

  it('a single roll for a monster in fog is not announced', async () => {
    const tokens = new Map([['t2', { id: 't2', name: 'Stalker', map_id: 'cold', col: 4, row: 4 }]]);
    const ui = {
      _toast: vi.fn(), ...rolls,
      chat: { announceMessage: vi.fn(async () => {}) },
      state: {
        tokens, powerLevels: gm.powerLevels, characters: new Map(), npcs: new Map(),
        settings: { systemConfig: dnd5e },
        initiative: { active: false, order: [] },
        updateInitiative: vi.fn(async () => {}),
      },
    };
    await addTokenToInitiative(ui, 't2');
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
  });

  it('a GM roll for a monster in fog is not announced, one for a player token is', async () => {
    const tokens = new Map([
      ['t1', { id: 't1', name: 'Hero', map_id: 'cold', col: 0, row: 0, owner_user_id: '@p1:m' }],
      ['t2', { id: 't2', name: 'Stalker', map_id: 'cold', col: 4, row: 4 }],
    ]);
    const ui = {
      _toast: vi.fn(), ...rolls,
      chat: { announceMessage: vi.fn(async () => {}) },
      state: {
        tokens, powerLevels: gm.powerLevels, widgetManager: gm.widgetManager, isGM: () => true,
        characters: new Map(), npcs: new Map(), settings: { systemConfig: dnd5e },
        initiative: { active: true, round: 1, current_index: 0, order: [
          { id: 'e1', token_id: 't1', name: 'Hero', initiative: null },
          { id: 'e2', token_id: 't2', name: 'Stalker', initiative: null },
        ] },
        updateInitiative: vi.fn(async (next) => { ui.state.initiative = next; }),
      },
    };
    await rollMyInitiative(ui, 't2');
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
    await rollMyInitiative(ui, 't1');
    expect(ui.chat.announceMessage).toHaveBeenCalledTimes(1);
  });

  it('announceInitiativeOrder and nextTurn skip a monster in fog', async () => {
    const tokens = new Map([
      ['t1', { id: 't1', name: 'Hero', map_id: 'cold', owner_user_id: '@p1:m' }],
      ['t2', { id: 't2', name: 'Stalker', map_id: 'cold', col: 4, row: 4 }],
    ]);
    const chat = {
      state: { settings: {}, tokens, powerLevels: gm.powerLevels },
      announcements: { combat: true },
      _send: vi.fn(async () => true),
    };
    await announceInitiativeOrder(chat, [
      { token_id: 't1', name: 'Hero', initiative: 15 },
      { token_id: 't2', name: 'Stalker', initiative: 20 },
    ]);
    expect(chat._send.mock.calls[0][0]).toContain('Hero');
    expect(chat._send.mock.calls[0][0]).not.toContain('Stalker');

    const ui = {
      _toast: vi.fn(), _isMyCombatTurn: () => true,
      chat: { announceTurn: vi.fn(async () => {}) },
      state: {
        isGM: () => true, settings: {}, tokens, powerLevels: gm.powerLevels,
        initiative: { active: true, round: 1, current_index: 0, order: [{ token_id: 't1', name: 'Hero' }, { token_id: 't2', name: 'Stalker' }] },
        updateInitiative: vi.fn(async (next) => { ui.state.initiative = next; }),
      },
    };
    await nextTurn(ui);
    expect(ui.chat.announceTurn).not.toHaveBeenCalled();
    await setTurn(ui, 0);
    expect(ui.chat.announceTurn).toHaveBeenCalledWith(1, 'Hero', 't1');
  });

  describe('damage and healing', () => {
    const tokens = new Map([
      ['t1', { id: 't1', name: 'Hero', map_id: 'cold', col: 0, row: 0, owner_user_id: '@p1:m' }],
      ['t2', { id: 't2', name: 'Stalker', map_id: 'cold', col: 4, row: 4 }],
      ['t3', { id: 't3', name: 'Rat', map_id: 'open', col: 1, row: 1 }],
    ]);
    const makeChat = (damage) => ({
      state: { settings: {}, tokens, powerLevels: gm.powerLevels },
      announcements: { damage },
      _send: vi.fn(async () => true),
    });
    const hit = (id) => ({ action: { target_token_id: id } });

    it('does not name a monster in fog in the room, with chat lines on or off', async () => {
      for (const damage of [true, false]) {
        const chat = makeChat(damage);
        expect(await announceDamage(chat, 'Stalker', 4, 6, 10, hit('t2'))).toBe(false);
        expect(await announceHeal(chat, 'Stalker', 4, 6, 10, hit('t2'))).toBe(false);
        expect(chat._send).not.toHaveBeenCalled();
      }
    });

    it('still announces a player token and a token in plain sight', async () => {
      const chat = makeChat(true);
      expect(await announceDamage(chat, 'Hero', 4, 6, 10, hit('t1'))).toBe(true);
      expect(await announceHeal(chat, 'Rat', 2, 6, 10, hit('t3'))).toBe(true);
    });

    it('logs a monster in fog locally for the GM instead of sending it', async () => {
      const chat = makeChat(true);
      const ui = {
        state: { ...chat.state, isGM: () => true, recordDamage: vi.fn() },
        _log: vi.fn(), _toast: vi.fn(),
        chat: {
          announceDamage: (...a) => announceDamage(chat, ...a),
          announceHeal: (...a) => announceHeal(chat, ...a),
        },
      };
      await handleDamage(ui, { detail: { tokenId: 't2', tokenName: 'Stalker', damage: 4, newHp: 6, maxHp: 10 } });
      await handleHeal(ui, { detail: { tokenId: 't2', tokenName: 'Stalker', heal: 2, newHp: 8, maxHp: 10 } });
      expect(chat._send).not.toHaveBeenCalled();
      expect(ui._log).toHaveBeenCalledTimes(2);
    });
  });
});
