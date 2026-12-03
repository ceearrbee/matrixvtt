import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  PointerSensor: {},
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
import { rollInitiative } from '../ui/combat/start-combat.js';
import { nextTurn, setTurn } from '../ui/combat/turn-flow.js';
import { announceInitiativeOrder } from '../chat/announcements.js';
import { registerStateEffects } from '../ui/state-effects.js';
import { initiativeSignal, tokensSignal } from '../state/signals.js';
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
  });

  afterEach(() => {
    cleanup();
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
    expect(ui.mapRenderer.panToToken).toHaveBeenCalledWith('t-pc');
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
