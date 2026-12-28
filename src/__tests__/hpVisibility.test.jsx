import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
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

import { buildGroup, updateGroup, partsOf } from '../map/layers/token-group.js';
import { showTokenContextMenu } from '../map/context-menus.js';
import { toggleTokenHPVisibility } from '../map/actions/tokens.js';
import { CombatInitiativeStrip } from '../ui/CombatInitiativeStrip.jsx';
import { InitiativeEntry } from '../ui/InitiativeEntry.jsx';
import { CombatTab } from '../ui/CombatTab.jsx';
import { announceDamage, announceHeal } from '../chat/announcements.js';
import { handleDamage, handleHeal } from '../ui/state-updater.js';
import { initiativeSignal, tokensSignal } from '../state/signals.js';
import dnd5e from '../content/rulesets/dnd5e.json';

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({
      canvas: this,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: () => ({ width: 0 }),
    }, {
      get(t, p) { return p in t ? t[p] : () => undefined; },
      set(t, p, v) { t[p] = v; return true; },
    });
  };
});

describe('Item 3B: Show HP to players toggle respected everywhere', () => {
  beforeEach(() => {
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    tokensSignal.value = new Map();
  });

  afterEach(() => {
    cleanup();
    document.querySelectorAll('.context-menu').forEach((m) => m.remove());
  });

  it('context-menus.js label reflects actual NPC HP visibility state and toggleTokenHPVisibility flips it', async () => {
    const npcHiddenDefault = { id: 't-npc', name: 'Goblin', type: 'npc', visible: true };
    const npcShown = { id: 't-npc2', name: 'Orc', type: 'npc', visible: true, show_hp: true };
    const updateToken = vi.fn().mockResolvedValue(undefined);
    const mr = {
      state: {
        isGM: () => true,
        initiative: { order: [] },
        tokens: new Map([['t-npc', npcHiddenDefault], ['t-npc2', npcShown]]),
        updateToken,
      },
      toggleTokenHPVisibility: (id) => toggleTokenHPVisibility(mr, id),
    };

    const menu1 = showTokenContextMenu(mr, npcHiddenDefault, 0, 0, {});
    const labels1 = [...menu1.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent);
    expect(labels1).toContain('Show HP to players');
    expect(labels1).not.toContain('Hide HP from players');

    await toggleTokenHPVisibility(mr, 't-npc');
    expect(updateToken).toHaveBeenCalledWith('t-npc', expect.objectContaining({ show_hp: true }));

    const menu2 = showTokenContextMenu(mr, npcShown, 0, 0, {});
    const labels2 = [...menu2.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent);
    expect(labels2).toContain('Hide HP from players');
  });

  it('token-group.js shows map HP bar for NPC to players only when show_hp is true', () => {
    const palette = { hpGood: 'G', hpWarn: 'W', hpDanger: 'D' };
    const makeMr = (isGM) => ({
      zoom: 1,
      _colors: palette,
      stage: { scaleX: () => 1 },
      state: {
        map: { grid_size_px: 40 },
        settings: {},
        isGM: () => isGM,
        initiative: { active: false },
        widgetManager: { userId: '@player:m' },
      },
    });

    const g1 = buildGroup();
    updateGroup(g1, { id: 'n1', name: 'Goblin', type: 'npc', col: 1, row: 1, size: 1, hp_current: 5, hp_max: 10 }, 'n1', makeMr(false));
    expect(partsOf.get(g1).hpFg.visible()).toBe(false);

    const g2 = buildGroup();
    updateGroup(g2, { id: 'n1', name: 'Goblin', type: 'npc', col: 1, row: 1, size: 1, hp_current: 5, hp_max: 10, show_hp: true }, 'n1', makeMr(false));
    expect(partsOf.get(g2).hpFg.visible()).toBe(true);

    const g3 = buildGroup();
    updateGroup(g3, { id: 'p1', name: 'Aria', type: 'pc', col: 1, row: 1, size: 1, hp_current: 5, hp_max: 10, show_hp: false }, 'p1', makeMr(false));
    expect(partsOf.get(g3).hpFg.visible()).toBe(false);
  });

  it('CombatInitiativeStrip, InitiativeEntry, and CombatTab hide HP for players when token HP is hidden', () => {
    const tokens = new Map([
      ['t-npc-hid', { id: 't-npc-hid', name: 'Goblin', type: 'npc', visible: true, hp_current: 4, hp_max: 7 }],
      ['t-npc-vis', { id: 't-npc-vis', name: 'Boss', type: 'npc', visible: true, show_hp: true, hp_current: 40, hp_max: 50 }],
    ]);
    const order = [
      { id: 'e1', token_id: 't-npc-hid', name: 'Goblin', hp_current: 4, hp_max: 7, initiative: 14 },
      { id: 'e2', token_id: 't-npc-vis', name: 'Boss', hp_current: 40, hp_max: 50, initiative: 10 },
    ];
    const ui = {
      state: {
        isGM: () => false,
        widgetManager: { userId: '@p1:m' },
        fog: { mode: null, revealed: [] },
        tokens,
        characters: new Map(),
        npcs: new Map(),
        settings: { systemConfig: dnd5e },
        initiative: { active: true, round: 1, current_index: 0, order },
        isTokenVisibleToPlayer: () => true,
      },
      _isMyCombatTurn: () => false,
    };
    initiativeSignal.value = ui.state.initiative;
    tokensSignal.value = tokens;

    const strip = render(h(CombatInitiativeStrip, { ui }));
    expect(strip.container.textContent).not.toContain('4/7');
    expect(strip.container.textContent).toContain('40/50');
    cleanup();

    const tab = render(h(CombatTab, { ui }));
    expect(tab.container.textContent).not.toContain('4/7');
    expect(tab.container.textContent).toContain('40/50');
    cleanup();

    const rowHidden = render(h(InitiativeEntry, {
      ui, entry: order[0], index: 0, current_index: 0, isGM: false, myTurn: false,
      actionEconomy: [], getHPPercentage: () => 50,
    }));
    expect(rowHidden.container.querySelector('.ie__hp-text')).toBeNull();
    expect(rowHidden.container.querySelector('.ie__hp-bar')).toBeNull();
  });

  it('announceDamage/announceHeal and handleDamage/handleHeal omit HP fraction when target HP is hidden from players', async () => {
    const chat = {
      state: { settings: {} },
      announcements: { damage: true },
      _send: vi.fn(async () => {}),
    };
    await announceDamage(chat, 'Goblin', 5, 2, 7, { showHp: false });
    expect(chat._send).toHaveBeenCalledWith(
      '**Goblin** takes 5 damage.',
      { vtt_action: expect.not.objectContaining({ hp: expect.anything() }) },
    );
    await announceHeal(chat, 'Goblin', 3, 5, 7, { showHp: false });
    expect(chat._send).toHaveBeenCalledWith(
      '**Goblin** regains 3 HP.',
      { vtt_action: expect.not.objectContaining({ hp: expect.anything() }) },
    );

    const ui = {
      state: {
        isGM: () => true,
        tokens: new Map([['t-npc', { id: 't-npc', name: 'Goblin', type: 'npc' }]]),
        recordDamage: vi.fn(),
      },
      _log: vi.fn(),
      _toast: vi.fn(),
      chat: {
        announceDamage: vi.fn(async () => {}),
        announceHeal: vi.fn(async () => {}),
      },
    };
    await handleDamage(ui, { detail: { tokenId: 't-npc', tokenName: 'Goblin', damage: 5, newHp: 2, maxHp: 7 } });
    expect(ui.chat.announceDamage).toHaveBeenCalledWith(
      'Goblin', 5, null, null, { showHp: false, action: { target_token_id: 't-npc' } },
    );

    await handleHeal(ui, { detail: { tokenId: 't-npc', tokenName: 'Goblin', heal: 3, newHp: 5, maxHp: 7 } });
    expect(ui.chat.announceHeal).toHaveBeenCalledWith(
      'Goblin', 3, null, null, { showHp: false, action: { target_token_id: 't-npc' } },
    );
  });
});
