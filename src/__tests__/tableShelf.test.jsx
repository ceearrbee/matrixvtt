/** The shelf at the left of the desk: what lies on it, one opened object at a time, and what outlives a closed one. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';

vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/DrawToolbar.jsx', () => ({ DrawToolbar: () => null }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => null }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => null }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/table/TurnCards.jsx', () => ({ TurnCards: () => null }));
vi.mock('../ui/keyboard-help.js', () => ({ showKeyboardHelp: vi.fn() }));
vi.mock('../ui/NewEntityMenu.jsx', () => ({ openNewMenu: vi.fn() }));

const { TableShell } = await import('../ui/table/TableShell.jsx');
const { activeMapIdSignal, npcsSignal, tokensSignal } = await import('../state/signals.js');
const { activeMapToolSignal, fullSheetOpenSignal, selectedNPCIdSignal, selectedTokenSignal, viewAsPlayerSignal } = await import('../state/ui-signals.js');
const { guideOpenSignal, closeGuide } = await import('../ui/guide-state.js');
const { closeOpenDrawer } = await import('../ui/close-drawer.js');
const { switchTab } = await import('../ui/tab-navigation.js');
const { TABS } = await import('../utils/constants.js');

const MAP = { id: 'm-1', name: 'Crypt' };
const RAT = { id: 't-rat', name: 'Cellar rat', type: 'npc', map_id: 'm-1', sheet_id: 'n-rat' };

function mount({ isGM = true, map = /** @type {any} */ (MAP) } = {}) {
  const widgetManager = { userId: '@me:m', roomId: '!r:m' };
  tokensSignal.value = new Map([[RAT.id, RAT]]);
  const state = /** @type {any} */ ({
    isGM: () => isGM, canDraw: () => true, map, widgetManager, initiative: { active: false, order: [] }, tokens: tokensSignal.value, fog: {}, powerLevels: {},
    characters: new Map(), npcs: new Map([['n-rat', { id: 'n-rat', type: 'npc', name: 'Cellar rat' }]]),
    handouts: new Map(), pages: new Map(), items: new Map(), spells: new Map(),
    maps: new Map([[MAP.id, MAP]]), settings: { name: 'Thursday group' }, roomMembers: [{ userId: '@me:m' }, { userId: '@kess:m' }],
    get selectedToken() { return selectedTokenSignal.value; }, getCurrentCharacter: () => null, canEditEntity: () => isGM,
  });
  activeMapIdSignal.value = map?.id ?? null;
  const ui = /** @type {any} */ ({
    state, widgetManager, _isMyCombatTurn: () => false, selectNPCById: vi.fn(), selectCharacterById: vi.fn(), setDrawTool: vi.fn(), rollInitiative: vi.fn(),
  });
  ui.switchTab = (tab) => switchTab(ui, tab);
  const view = render(h(TableShell, { ui }));
  const shelf = () => /** @type {HTMLElement} */ (view.container.querySelector('.shelf'));
  const thing = (name) => /** @type {HTMLElement} */ ([...shelf().querySelectorAll('button')].find((b) => b.querySelector('.shelf__name').textContent.startsWith(name)));
  const opened = () => [...view.container.querySelectorAll('.open-thing')].map((e) => e.getAttribute('aria-label'));
  return { ui, map, shelf, thing, opened, ...view };
}

const press = (el) => { el.focus(); fireEvent.click(el); };

afterEach(() => {
  cleanup();
  closeGuide();
  activeMapIdSignal.value = null; tokensSignal.value = new Map(); npcsSignal.value = new Map();
  activeMapToolSignal.value = 'pointer'; selectedTokenSignal.value = null; selectedNPCIdSignal.value = null; fullSheetOpenSignal.value = false;
});

describe('what lies on the shelf', () => {
  const words = (shelf) => [...shelf().querySelectorAll('.shelf__name')].map((b) => b.textContent);

  it('is six labelled objects for the GM, all closed', () => {
    const { shelf, opened } = mount();
    expect(words(shelf)).toEqual(['Maps & handouts', 'People', 'Notes', 'Map tools', 'Sheet', 'Guide']);
    expect([...shelf().querySelectorAll('button')].map((b) => b.getAttribute('aria-expanded'))).toEqual(Array(6).fill('false'));
    expect(opened()).toEqual([]);
  });

  it('has no map tools while no map is down', () => {
    expect(words(mount({ map: null }).shelf)).not.toContain('Map tools');
  });

  it('gives a player nothing that only the GM may see', () => {
    const { shelf } = mount({ isGM: false });
    expect(words(shelf)).not.toContain('Maps');
    expect(words(shelf)).not.toContain('Notes');
  });
});

describe('opening an object', () => {
  it('opens one at a time, and says which is open', () => {
    const { thing, opened } = mount();
    press(thing('Maps'));
    expect(opened()).toEqual(['Maps & handouts']);
    expect(thing('Maps').getAttribute('aria-expanded')).toBe('true');
    press(thing('Notes'));
    expect(opened()).toEqual(['Notes']);
    expect(thing('Maps').getAttribute('aria-expanded')).toBe('false');
    press(thing('Notes'));
    expect(opened()).toEqual([]);
  });

  it('takes the focus, and gives it back on Escape', () => {
    const { container, thing, opened } = mount();
    press(thing('Maps'));
    const panel = container.querySelector('.open-thing');
    expect(document.activeElement).toBe(panel);
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(opened()).toEqual([]);
    expect(document.activeElement).toBe(thing('Maps'));
  });

  it('closes on its button, and on an Escape pressed elsewhere', () => {
    const { getByRole, thing, opened } = mount();
    press(thing('Maps'));
    fireEvent.click(getByRole('button', { name: 'Close Maps & handouts' }));
    expect(opened()).toEqual([]);
    press(thing('Notes'));
    act(() => { expect(closeOpenDrawer()).toBe(true); });
    expect(opened()).toEqual([]);
  });
});

describe('the map tools', () => {
  it('close when a tool is taken, and the shelf names it', () => {
    const { getByRole, thing, opened } = mount();
    press(thing('Map tools'));
    fireEvent.click(getByRole('button', { name: 'Measure' }));
    expect(opened()).toEqual([]);
    expect(activeMapToolSignal.value).toBe('measure');
    expect(thing('Map tools').textContent).toContain('Measure');
  });

  it('say on the shelf that the GM looks at the map as a player', () => {
    const { thing } = mount();
    act(() => { viewAsPlayerSignal.value = true; });
    expect(thing('Map tools').textContent).toContain('Player view');
    act(() => { viewAsPlayerSignal.value = false; });
    expect(thing('Map tools').textContent).not.toContain('Player view');
  });

  it('go back to the pointer when the map is put away', () => {
    const { ui } = mount();
    act(() => { activeMapToolSignal.value = 'measure'; });
    ui.state.map = null;
    act(() => { activeMapIdSignal.value = null; });
    expect(activeMapToolSignal.value).toBe('pointer');
  });

  it('stay shut when a token is selected, whose commands are in the bar over the map', () => {
    const { opened } = mount();
    act(() => { selectedTokenSignal.value = RAT.id; });
    expect(opened()).toEqual([]);
  });

  it('step aside for the fog controls, which lie over the map', () => {
    const { container, getByRole, thing, opened } = mount();
    press(thing('Map tools'));
    fireEvent.click(getByRole('button', { name: 'Fog' }));
    expect(opened()).toEqual([]);
    expect(container.querySelector('.fog-strip')).not.toBeNull();
  });
});

describe('People', () => {
  it('open beside the shelf, in place of what was open there', () => {
    const { container, thing, opened } = mount();
    press(thing('Maps'));
    press(thing('People'));
    expect(opened()).toEqual(['People']);
    expect(container.querySelector('.full-sheet')).toBeNull();
    expect(thing('People').getAttribute('aria-expanded')).toBe('true');
    expect(thing('Sheet').getAttribute('aria-expanded')).toBe('false');
    press(thing('People'));
    expect(opened()).toEqual([]);
    press(thing('People'));
    press(thing('Notes'));
    expect(opened()).toEqual(['Notes']);
    expect(fullSheetOpenSignal.value).toBe(false);
  });

  it('open for whatever asks for the party, or for the NPCs with none chosen', () => {
    const { ui, container, opened } = mount();
    npcsSignal.value = ui.state.npcs;
    act(() => ui.switchTab(TABS.PARTY));
    expect(opened()).toEqual(['People']);
    act(() => { ui.state.selectedNPCId = 'n-rat'; selectedNPCIdSignal.value = 'n-rat'; ui.switchTab(TABS.NPC); });
    expect(opened()).toEqual([]);
    expect(container.querySelector('.full-sheet')).not.toBeNull();
    act(() => { ui.state.selectedNPCId = null; selectedNPCIdSignal.value = null; });
    expect(opened()).toEqual(['People']);
    expect(container.querySelector('.full-sheet')).toBeNull();
  });

  it('leave the arrow keys on the map when a press there closed the sheet', () => {
    const { ui, container } = mount();
    const map = /** @type {HTMLElement} */ (container.querySelector('.almanac-map'));
    map.tabIndex = 0; map.focus();
    act(() => ui.switchTab(TABS.NPC));
    expect(document.activeElement).toBe(map);
  });
});

describe('the objects that open something else', () => {
  it('open the sheet of the selected creature', () => {
    const { ui, thing } = mount();
    act(() => { selectedTokenSignal.value = RAT.id; });
    press(thing('Sheet'));
    expect(ui.selectNPCById).toHaveBeenCalledWith('n-rat');
  });

  it('open the guide, and close it on a second press', () => {
    const { thing } = mount();
    press(thing('Guide'));
    expect(guideOpenSignal.value).toBe(true);
    press(thing('Guide'));
    expect(guideOpenSignal.value).toBe(false);
  });
});

describe('starting a fight', () => {
  it('is one button beside the dice for the GM, and absent for a player', () => {
    const { ui, getAllByRole } = mount();
    const start = getAllByRole('button', { name: 'Start combat' });
    expect(start).toHaveLength(1);
    fireEvent.click(start[0]);
    expect(ui.rollInitiative).toHaveBeenCalled();
    cleanup();
    expect(mount({ isGM: false }).queryByRole('button', { name: 'Start combat' })).toBeNull();
  });
});
