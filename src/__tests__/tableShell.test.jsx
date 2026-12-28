/** The Table look: book or map by state, the notebook, the turn cards and the campaign plate. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act, fireEvent, within } from '@testing-library/preact';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  horizontalListSortingStrategy: vi.fn(), verticalListSortingStrategy: vi.fn(),
}));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: (p) => h('div', { 'data-stub': 'map', 'data-bare': String(!!p.bare) }) }));
vi.mock('../ui/DrawToolbar.jsx', () => ({ DrawToolbar: () => h('div', { 'data-stub': 'tools' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: (p) => h('div', { 'data-stub': 'log', 'data-fold': String(p.fold) }) }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: (p) => h('div', { 'data-stub': 'composer', 'data-dice': String(p.dice) }) }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => h('div', { 'data-stub': 'companion' }) }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null, openDoc: () => {} }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/keyboard-help.js', () => ({ showKeyboardHelp: vi.fn() }));
vi.mock('../ui/NewEntityMenu.jsx', () => ({ openNewMenu: vi.fn() }));

const { TableShell } = await import('../ui/table/TableShell.jsx');
const { openNewMenu } = await import('../ui/NewEntityMenu.jsx');
const {
  activeMapIdSignal, initiativeSignal, tokensSignal, charactersSignal, pendingKnocksSignal, roomAccessSignal, fogSignal,
} = await import('../state/signals.js');
const { activeChannelSignal, syncOkSignal, notebookPageSignal } = await import('../state/ui-signals.js');
const { switchTab } = await import('../ui/tab-navigation.js');
const { isTokenVisibleToPlayer } = await import('../state/reader.js');
const { CHANNEL_KEYS } = await import('../utils/constants.js');
const { FOG_MODES } = await import('../utils/ui-constants.js');

const TOKENS = new Map([
  ['t-mine', { id: 't-mine', name: 'Mara', type: 'pc', map_id: 'm-1', col: 0, row: 0, owner_user_id: '@me:m', hp_current: 9, hp_max: 12 }],
  ['t-seen', { id: 't-seen', name: 'Rat', type: 'npc', map_id: 'm-1', col: 1, row: 1 }],
  ['t-hidden', { id: 't-hidden', name: 'Ambusher', type: 'npc', map_id: 'm-1', col: 1, row: 1, visible: false }],
  ['t-fogged', { id: 't-fogged', name: 'Lurker', type: 'npc', map_id: 'm-1', col: 8, row: 8 }],
]);
const ORDER = [...TOKENS.values()].map((t) => ({ token_id: t.id, name: t.name, hp_current: 5, hp_max: 12 }));

function makeUi({ isGM = false, map = null, fighting = false, canLeave = true } = {}) {
  const initiative = fighting
    ? { active: true, round: 2, current_index: 0, order: ORDER }
    : { active: false, order: [] };
  const widgetManager = { userId: '@me:m', roomId: '!r:m', canLeave };
  const state = /** @type {any} */ ({
    isGM: () => isGM, map, initiative, widgetManager,
    tokens: TOKENS, fog: { mode: FOG_MODES.HIDDEN, revealed: ['1,1'] },
    characters: charactersSignal.value, npcs: new Map(), handouts: new Map(), pages: new Map(), maps: new Map(map ? [[map.id, map]] : []),
    settings: { name: 'Thursday group' }, roomMembers: [],
    selectedToken: null, getCurrentCharacter: () => null, canEditEntity: () => isGM,
  });
  state.isTokenVisibleToPlayer = (token, set) => isTokenVisibleToPlayer(
    { ...state, isGM: undefined, fog: state.fog, widgetManager, powerLevels: {} }, token, set);
  activeMapIdSignal.value = map?.id ?? null;
  fogSignal.value = new Map([['m-1', state.fog]]);
  initiativeSignal.value = initiative;
  tokensSignal.value = TOKENS;
  return /** @type {any} */ ({ state, widgetManager, activityLog: [], openSettings: vi.fn(), nextTurn: vi.fn(), switchTab: vi.fn(),
    _isMyCombatTurn: () => !isGM });
}
const MAP = { id: 'm-1', name: 'Crypt' };
const mount = (opts) => {
  const ui = makeUi(opts);
  return { ui, ...render(h(TableShell, { ui })) };
};
const q = (c, sel) => c.querySelector(sel);

function reset() {
  cleanup();
  activeMapIdSignal.value = null;
  fogSignal.value = new Map();
  initiativeSignal.value = { active: false, order: [] };
  tokensSignal.value = new Map();
  charactersSignal.value = new Map();
  pendingKnocksSignal.value = [];
  roomAccessSignal.value = { ...roomAccessSignal.value, joinRule: null };
  activeChannelSignal.value = CHANNEL_KEYS.LIVE;
  syncOkSignal.value = true;
  notebookPageSignal.value = 'story';
}

describe('Table look', () => {
  beforeEach(reset);
  afterEach(reset);

  it('opens the book in the middle when no map is down, with no map and no tools', () => {
    const { container } = mount();
    expect(q(container, '.notebook').dataset.open).toBe('true');
    expect(q(container, '[data-stub="map"]')).toBeNull();
    expect(q(container, '[data-stub="tools"]')).toBeNull();
    expect(q(container, '#main-content')).toBe(q(container, '.notebook'));
  });

  it('puts the map in the middle, with the shelf at the left and the book at the side', () => {
    const { container } = mount({ map: MAP, isGM: true });
    expect(q(container, '[data-stub="map"]').dataset.bare).toBe('true');
    expect(q(container, '.table-tool-tray')).toBeNull();
    expect(q(container, '.shelf [data-thing="tools"]')).not.toBeNull();
    expect(q(container, '.map-tray')).toBeNull();
    expect(q(container, '.table-rail')).toBeNull();
    expect(q(container, '.notebook').dataset.open).toBe('false');
  });

  it('keeps the same story and composer nodes when a map is put down and away', () => {
    const { container, ui } = mount();
    const before = [q(container, '[data-stub="log"]'), q(container, '[data-stub="composer"]')];
    for (const map of [MAP, null]) {
      ui.state.map = map;
      act(() => { activeMapIdSignal.value = map?.id ?? null; });
      expect(q(container, '[data-stub="log"]')).toBe(before[0]);
      expect(q(container, '[data-stub="composer"]')).toBe(before[1]);
    }
  });

  it('gives everyone one set of dice and one way to end a turn', () => {
    const { container, getAllByRole } = mount({ map: MAP, isGM: true, fighting: true });
    expect(q(container, '[data-stub="composer"]').dataset.dice).toBe('false');
    expect(container.querySelectorAll('.dice-tray')).toHaveLength(1);
    expect(getAllByRole('button', { name: 'Next turn' })).toHaveLength(1);
  });

  it('opens the full sheet on request, not on arrival', () => {
    const { container, ui } = mount({ map: MAP });
    ui.state.getCurrentCharacter = () => ({ id: 'c-1' });
    expect(q(container, '[data-stub="companion"]')).toBeNull();
    act(() => switchTab(ui, 'sheet'));
    expect(q(container, '[data-stub="companion"]')).not.toBeNull();
  });

  it('never folds the story, which takes no height from the map here', () => {
    const { container } = mount({ map: MAP });
    expect(q(container, '[data-stub="log"]').dataset.fold).toBe('false');
  });
});

describe('fight controls', () => {
  beforeEach(reset);
  afterEach(reset);

  it('start where the turn button lies during a fight', () => {
    const { container, getByRole } = mount({ map: MAP, isGM: true });
    expect(q(container, '.turn-cards #start-combat-btn')).toBeNull();
    expect(getByRole('button', { name: 'Start combat' }).closest('.dice-row')).not.toBeNull();
  });

  it('leave Previous turn and End combat to the menu beside Next turn', () => {
    const { container, getByRole } = mount({ map: MAP, isGM: true, fighting: true });
    expect(q(container, '.combat-init-strip__actions')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Fight controls' }));
    expect(getByRole('menuitem', { name: /^Previous turn/ })).toBeTruthy();
  });
});

describe('notebook', () => {
  beforeEach(reset);
  afterEach(reset);
  const page = (c, name) => q(c, `[data-page="${name}"]`);

  it('shows both pages when open, and one at a time at the side of a map', () => {
    const open = mount();
    expect(page(open.container, 'journal').hidden).toBe(false);
    expect(page(open.container, 'story').hidden).toBe(false);
    reset();

    const { container, getByRole } = mount({ map: MAP });
    expect(page(container, 'journal').hidden).toBe(true);
    fireEvent.click(getByRole('button', { name: 'Journal' }));
    expect(page(container, 'journal').hidden).toBe(false);
    expect(page(container, 'story').hidden).toBe(true);
    expect(notebookPageSignal.value).toBe('journal');
  });

  it('turns to the story when a scene is picked', () => {
    const { container, getByRole } = mount({ map: MAP });
    fireEvent.click(getByRole('button', { name: 'Journal' }));
    act(() => { activeChannelSignal.value = `${CHANNEL_KEYS.SCENE_PREFIX}$one`; });
    expect(page(container, 'story').hidden).toBe(false);
  });
});

describe('turn cards', () => {
  beforeEach(reset);
  afterEach(reset);
  const names = (c) => [...c.querySelectorAll('.combat-init-strip__name')].map((n) => n.textContent);

  it('leaves hidden and fogged tokens out for a player', () => {
    const { container } = mount({ map: MAP, fighting: true });
    expect(names(container)).toEqual(['Mara', 'Rat']);
    expect(container.textContent).not.toContain('Ambusher');
    expect(container.textContent).not.toContain('Lurker');
  });

  it('shows a player no hit points for a creature that keeps them private', () => {
    const { container } = mount({ map: MAP, fighting: true });
    const rows = [...container.querySelectorAll('.combat-init-strip__row')];
    expect(rows[0].textContent).toContain('5/12');
    expect(rows[1].textContent).not.toContain('5/12');
  });

  it('shows the GM everyone', () => {
    const { container } = mount({ isGM: true, map: MAP, fighting: true });
    expect(names(container)).toEqual(['Mara', 'Rat', 'Ambusher', 'Lurker']);
  });

  it('lets the player end their turn with the book open', () => {
    const { ui, getByRole } = mount({ fighting: true });
    fireEvent.click(getByRole('button', { name: 'End turn' }));
    expect(ui.nextTurn).toHaveBeenCalledTimes(1);
  });

  it('shows the party outside a fight, with hit points only where the system has them', () => {
    charactersSignal.value = new Map([
      ['a', { id: 'a', name: 'Mara', hp_current: 9, hp_max: 12 }],
      ['b', { id: 'b', name: 'Kess' }],
    ]);
    const { container } = mount();
    const cards = [...container.querySelectorAll('.party-cards .name-card')].map((c) => c.textContent);
    expect(cards[0]).toContain('9/12');
    expect(cards[1]).toMatch(/Kess$/);
  });

  it('brings join requests to the GM', () => {
    pendingKnocksSignal.value = [{ userId: '@new:m', displayname: 'Newcomer' }];
    const { getByText } = mount({ isGM: true });
    expect(getByText('Newcomer')).toBeTruthy();
  });
});

describe('campaign plate', () => {
  beforeEach(reset);
  afterEach(reset);
  const openMenu = (r) => {
    fireEvent.click(r.getByRole('button', { name: /^Thursday group/ }));
    return within(/** @type {HTMLElement} */ (document.querySelector('[data-floating-popup="campaign"]')));
  };

  it('opens the campaign menu, which reaches Settings', () => {
    const r = mount();
    fireEvent.click(openMenu(r).getByRole('menuitem', { name: 'Settings' }));
    expect(r.ui.openSettings).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-floating-popup="campaign"]')).toBeNull();
  });

  it('closes on a second press', () => {
    const r = mount();
    openMenu(r);
    const name = r.getByRole('button', { name: /^Thursday group/ });
    fireEvent.mouseDown(name);
    fireEvent.click(name);
    expect(document.querySelector('[data-floating-popup="campaign"]')).toBeNull();
  });

  it('offers Create new to the GM only', () => {
    const gm = mount({ isGM: true });
    fireEvent.click(openMenu(gm).getByRole('button', { name: 'Create new' }));
    expect(openNewMenu).toHaveBeenCalledWith(gm.ui);
    reset();
    expect(openMenu(mount()).queryByRole('button', { name: 'Create new' })).toBeNull();
  });

  it('offers the way back to the campaign list only where there is one', () => {
    expect(openMenu(mount()).queryByRole('button', { name: 'Switch campaign' })).not.toBeNull();
    reset();
    expect(openMenu(mount({ canLeave: false })).queryByRole('button', { name: 'Switch campaign' })).toBeNull();
  });

  it('shows only the name and the connection, and keeps the guide and the people in the menu', () => {
    const r = mount({ isGM: true });
    r.ui.state.roomMembers = [{ userId: '@me:m', displayname: 'Me' }, { userId: '@kess:m', displayname: 'Kess' }];
    const plate = within(/** @type {HTMLElement} */ (q(r.container, '.campaign-plate')));
    expect(plate.getAllByRole('button').map((b) => b.getAttribute('aria-label')))
      .toEqual(['Thursday group, menu', expect.stringMatching(/^Connection status/)]);
    const menu = openMenu(r);
    fireEvent.click(menu.getByRole('button', { name: '2 online' }));
    expect(menu.getByRole('button', { name: 'Ban Kess' })).toBeTruthy();
    expect(menu.getAllByRole('menuitem', { name: 'Guide' })).toHaveLength(1);
    // Left open on a phone, the menu would cover the question.
    fireEvent.click(menu.getByRole('button', { name: 'Kick Kess' }));
    expect(document.querySelector('[data-floating-popup="campaign"]')).toBeNull();
  });

  it('says when the connection is down and when the room is public', () => {
    const { container } = mount();
    expect(q(container, '.campaign-plate').textContent).not.toMatch(/Reconnecting|Public room/);
    act(() => {
      syncOkSignal.value = false;
      roomAccessSignal.value = { ...roomAccessSignal.value, joinRule: 'public' };
    });
    expect(q(container, '.campaign-plate').textContent).toMatch(/Reconnecting/);
    expect(q(container, '.campaign-plate').textContent).toMatch(/Public room/);
  });
});
