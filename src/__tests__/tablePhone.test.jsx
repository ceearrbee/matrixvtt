/** The Table look on a phone: the views at the foot, the drawers, and the card of the turn. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, act, within } from '@testing-library/preact';

vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => null }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => null, StartCombatButton: () => h('button', null, 'Start combat') }));
vi.mock('../ui/KnockRequests.jsx', () => ({ KnockRequests: () => null }));
vi.mock('../ui/keyboard-help.js', () => ({ showKeyboardHelp: vi.fn() }));
vi.mock('../ui/NewEntityMenu.jsx', () => ({ openNewMenu: vi.fn() }));

const { TableShell } = await import('../ui/table/TableShell.jsx');
const { trackSummary } = await import('../ui/table/seat.js');
const { isChatShowing } = await import('../ui/phone-dock.js');
const { activeMapIdSignal, charactersSignal, initiativeSignal, tokensSignal } = await import('../state/signals.js');
const { activeMapToolSignal, activeTabSignal, fullSheetOpenSignal, mobilePaneSignal, mobilePaneChosenSignal, notebookPageSignal } = await import('../state/ui-signals.js');

const { TABS } = await import('../utils/constants.js');

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const MARA = { id: 'c-1', type: 'pc', name: 'Mara', attributes: { dex: 14 }, hp_current: 9, hp_max: 12, ac: 15, player_user_id: '@me:m',
  actions: [{ name: 'Axe', attack_bonus: 5, damage: '1d8+3' }, { name: 'Bow', attack_bonus: 4, damage: '1d6' }] };
const TOKEN = { id: 't-mara', name: 'Mara', sheet_id: 'c-1', owner_user_id: '@me:m', map_id: 'm-1', conditions: [] };
const MAP = { id: 'm-1', name: 'Crypt' };
const openSheet = () => { fullSheetOpenSignal.value = true; };

/** @param {{ isGM?: boolean, map?: any, token?: object, entry?: object, system?: string, character?: any, canEdit?: boolean }} [opts] */
function mount({ isGM = false, map = MAP, token = {}, entry, system = 'dnd5e', character = MARA, canEdit = true } = {}) {
  const widgetManager = { userId: '@me:m', roomId: '!r:m' };
  const initiative = entry
    ? { active: true, round: 1, current_index: 0, order: [{ token_id: 't-mara', name: 'Mara', ...entry }] }
    : { active: false, order: [] };
  const tokens = new Map([['t-mara', { ...TOKEN, ...token }]]);
  const state = /** @type {any} */ ({
    isGM: () => isGM, canDraw: () => true, map, widgetManager, initiative, tokens, fog: {}, isTokenVisibleToPlayer: () => true,
    characters: new Map(character ? [['c-1', character]] : []), npcs: new Map(), handouts: new Map(), pages: new Map(), items: new Map(), spells: new Map(),
    maps: new Map(map ? [[map.id, map]] : []), settings: { name: 'Thursday group', system, systemConfig: ruleset(system) }, roomMembers: [],
    selectedToken: null, getCurrentCharacter: () => null, canEditEntity: () => canEdit, powerLevels: {}, yjs: { settingsMap: new Map([['', {}]]) },
  });
  activeMapIdSignal.value = map?.id ?? null;
  charactersSignal.value = state.characters;
  initiativeSignal.value = initiative;
  tokensSignal.value = tokens;
  const ui = /** @type {any} */ ({
    state, widgetManager, activityLog: [], switchTab: vi.fn(openSheet), selectCharacterById: vi.fn(openSheet), selectNPCById: vi.fn(openSheet), _isMyCombatTurn: () => !isGM,
    setDrawTool: vi.fn(), adjustHP: vi.fn(), nextTurn: vi.fn(async () => {}), rollDice: vi.fn(), _toast: vi.fn(), showCharacterWizard: vi.fn(),
    mapRenderer: { showConditionDialog: vi.fn(), removeCondition: vi.fn(), fitToViewport: vi.fn(), frameToken: vi.fn() },
  });
  const view = render(h(TableShell, { ui }));
  const surface = /** @type {HTMLElement} */ (view.container.querySelector('.table-surface'));
  const nav = (name) => fireEvent.click(within(view.getByRole('navigation', { name: 'Main views' })).getByRole('button', { name }));
  const q = (sel) => /** @type {HTMLElement} */ (view.container.querySelector(sel));
  return { ui, surface, nav, q, ...view };
}

beforeEach(() => {
  localStorage.setItem('vtt:readable-notice-seen:!r:m::@me:m', '1');
  vi.stubGlobal('matchMedia', (query) => ({ matches: query.includes('max-width: 768px'), addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  activeMapIdSignal.value = null;
  activeMapToolSignal.value = 'pointer';
  mobilePaneSignal.value = 'chat';
  notebookPageSignal.value = 'story';
  fullSheetOpenSignal.value = false; activeTabSignal.value = TABS.SHEET;
  charactersSignal.value = new Map();
  mobilePaneChosenSignal.value = false;
  initiativeSignal.value = { active: false, order: [] };
  tokensSignal.value = new Map();
});

describe('the views at the foot', () => {
  it.each([[true], [false]])('are the same five for everyone (GM: %s)', (isGM) => {
    const { getByRole } = mount({ isGM });
    const nav = within(getByRole('navigation', { name: 'Main views' }));
    expect(nav.getAllByRole('button').map((b) => b.textContent)).toEqual(['Table', 'Story', 'Sheet', 'Dice', 'Things']);
    expect(nav.getByRole('button', { name: 'Table' }).getAttribute('aria-current')).toBe('page');
  });

  it('turn to the story and back', () => {
    const { surface, nav } = mount();
    expect(surface.dataset.pane).toBe('table');
    nav('Story');
    expect(surface.dataset.pane).toBe('book');
    nav('Table');
    expect(surface.dataset.pane).toBe('table');
  });

  it('open the sheet as a view, which leaves the foot in use', () => {
    const { q, nav, getByRole } = mount();
    nav('Sheet');
    expect(q('.full-sheet').getAttribute('aria-modal')).toBeNull();
    expect(getByRole('button', { name: 'Sheet' }).getAttribute('aria-current')).toBe('page');
    nav('Story');
    expect(q('.full-sheet')).toBeNull();
  });

  it('list the people under Sheet until one is chosen, and a name opens their sheet', () => {
    const { ui, q, nav } = mount({ isGM: true });
    nav('Sheet');
    expect(q('.full-sheet .entity-list')).toBeNull();
    fireEvent.click(within(q('.full-sheet')).getByRole('button', { name: 'Mara' }));
    expect(ui.selectCharacterById).toHaveBeenCalledWith('c-1');
  });

  it('keep the book to one page at a time, map or no map', () => {
    const { q } = mount({ map: null });
    expect(q('[data-page="journal"]').hidden).toBe(true);
    expect(q('[data-page="story"]').hidden).toBe(false);
  });
});

describe('drawers', () => {
  it('Dice lie over the table in place of the turn card, from any view', () => {
    const { ui, surface, nav, q, getByRole } = mount();
    expect(q('.dice-tray')).toBeNull();
    nav('Story');
    nav('Dice');
    expect(surface.dataset.pane).toBe('table');
    expect(q('.phone-turn')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Roll d20' }));
    expect(ui.rollDice).toHaveBeenCalledWith('1d20');
    nav('Dice');
    expect(q('.dice-tray')).toBeNull();
    expect(q('.phone-turn')).not.toBeNull();
  });

  const words = (q) => [...q('.shelf').querySelectorAll('button')].map((b) => b.textContent);
  it('Things hold what the desk has on its shelf, with the journal in place of the sheet', () => {
    const gm = mount({ isGM: true });
    gm.nav('Things');
    expect(words(gm.q)).toEqual(['Maps & handouts', 'People', 'Notes', 'Map tools', 'Journal', 'Guide']);
    cleanup();
    const player = mount();
    player.nav('Things');
    expect(words(player.q)).toEqual(['Cards', 'People', 'Map tools', 'Journal', 'Guide']);
  });

  it('People open there for whatever asks for the party, also from the story', () => {
    const { surface, nav, q, getByRole } = mount();
    nav('Story');
    act(() => { activeTabSignal.value = TABS.PARTY; openSheet(); });
    expect(q('.open-thing').getAttribute('aria-label')).toBe('People');
    expect(q('.full-sheet')).toBeNull();
    expect(surface.dataset.pane).toBe('table');
    expect(getByRole('button', { name: 'Things' }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(getByRole('button', { name: 'Close People' }));
    expect(q('.open-thing')).toBeNull();
  });

  it('an opened object gives the focus back to Things', () => {
    const { nav, q, getByRole } = mount({ isGM: true });
    nav('Things');
    fireEvent.click(getByRole('button', { name: 'Notes' }));
    expect(q('.shelf')).toBeNull();
    expect(document.activeElement).toBe(q('.open-thing'));
    fireEvent.click(getByRole('button', { name: 'Close Notes' }));
    expect(q('.open-thing')).toBeNull();
    expect(document.activeElement).toBe(getByRole('button', { name: 'Things' }));
  });

  it('Things shows the shelf again while an object is open', () => {
    const { nav, q, getByRole } = mount({ isGM: true });
    nav('Things');
    fireEvent.click(getByRole('button', { name: 'Notes' }));
    nav('Things');
    expect(q('.shelf')).not.toBeNull();
  });

  it('Journal turns the book to its journal', () => {
    const { surface, nav, q } = mount();
    nav('Things');
    fireEvent.click(within(q('.shelf')).getByRole('button', { name: 'Journal' }));
    expect(surface.dataset.pane).toBe('book');
    expect(q('[data-page="journal"]').hidden).toBe(false);
  });

  it('a player without a character finds them open, and may watch', () => {
    const { nav, q, getByRole } = mount({ character: null });
    expect(getByRole('heading', { name: 'Who are you?' })).toBeTruthy();
    fireEvent.click(getByRole('button', { name: /^Just watch/ }));
    expect(q('.open-thing')).toBeNull();
    nav('Things');
    fireEvent.click(getByRole('button', { name: 'Choose a character' }));
    expect(getByRole('heading', { name: 'Who are you?' })).toBeTruthy();
  });
});

describe('the card of the turn', () => {
  const card = (view) => within(view.q('.phone-turn'));

  it('holds hit points, two attacks and the end of the turn', () => {
    const view = mount({ entry: { hp_current: 9, hp_max: 12 } });
    expect(view.q('.phone-turn').textContent).toContain('9/12');
    expect(card(view).getByRole('button', { name: /^Axe/ })).toBeTruthy();
    expect(card(view).getByRole('button', { name: /^Bow/ })).toBeTruthy();
    fireEvent.click(card(view).getByRole('button', { name: 'Lose 1 HP' }));
    fireEvent.click(card(view).getByRole('button', { name: 'Gain 1 HP' }));
    expect(view.ui.adjustHP.mock.calls).toEqual([['c-1', -1, 'pc'], ['c-1', 1, 'pc']]);
    fireEvent.click(card(view).getByRole('button', { name: 'End turn' }));
    expect(view.ui.nextTurn).toHaveBeenCalledTimes(1);
  });

  it('opens the sheet of whoever is on it', () => {
    const view = mount();
    fireEvent.click(card(view).getByRole('button', { name: 'Open the sheet of Mara' }));
    expect(view.ui.selectCharacterById).toHaveBeenCalledWith('c-1');
  });

  it('has no steps for a sheet the viewer cannot change', () => {
    expect(card(mount({ isGM: true, entry: {}, canEdit: false })).queryByRole('button', { name: 'Lose 1 HP' })).toBeNull();
  });

  it('shows the track of a system without hit points, which the sheet changes', () => {
    const view = mount({ system: 'fate', character: { ...MARA, hp_current: undefined, hp_max: undefined, stress: { Physical: [true, false] } } });
    expect(view.q('.phone-turn').textContent).toContain('Stress 1/');
    expect(card(view).queryByRole('button', { name: 'Lose 1 HP' })).toBeNull();
  });

  it('steps aside for a tool in hand, which can be put away', () => {
    const { q, getByRole } = mount();
    act(() => { activeMapToolSignal.value = 'measure'; });
    expect(q('.phone-turn')).toBeNull();
    expect(q('.phone-tool').textContent).toContain('Measure');
    fireEvent.click(getByRole('button', { name: 'Put away' }));
    expect(activeMapToolSignal.value).toBe('pointer');
    expect(q('.phone-turn')).not.toBeNull();
  });

  it('closes the tray once a tool is taken from it', () => {
    const { nav, q, getByRole } = mount();
    nav('Things');
    fireEvent.click(getByRole('button', { name: 'Map tools' }));
    expect(q('.open-thing')).not.toBeNull();
    act(() => { activeMapToolSignal.value = 'measure'; });
    expect(q('.open-thing')).toBeNull();
  });
});

describe('the map', () => {
  it('goes to whoever has the turn, and shows the whole map on request', () => {
    const { ui, getByRole } = mount({ entry: {} });
    expect(ui.mapRenderer.frameToken).toHaveBeenLastCalledWith('t-mara');
    fireEvent.click(getByRole('button', { name: 'Show the whole map' }));
    expect(ui.mapRenderer.fitToViewport).toHaveBeenCalled();
    act(() => { initiativeSignal.value = { active: false, order: [] }; });
    expect(ui.mapRenderer.frameToken).toHaveBeenLastCalledWith(null);
  });
});

describe('trackSummary', () => {
  const summary = (name, entity) => trackSummary(ruleset(name).character_sheet.sections, entity);
  it('reads the first track of each kind of ruleset', () => {
    expect(summary('dnd5e', MARA)).toEqual({ label: 'HP', value: 9, max: 12 });
    expect(summary('fate', { stress: { Physical: [true, false, false] } })).toEqual({ label: 'Stress', value: 1, max: 6 });
    expect(summary('savage-worlds', { wounds_count: 2, wounds_max: 3 })).toEqual({ label: 'Wounds', value: 2, max: 3 });
    expect(trackSummary([], MARA)).toBeNull();
  });
});

describe('unread chat', () => {
  it('counts a map pane as reading only where chat shows beside the map', () => {
    expect(isChatShowing({ isMobile: true, pane: 'map' })).toBe(true);
    expect(isChatShowing({ isMobile: true, pane: 'map', beside: false })).toBe(false);
    expect(isChatShowing({ isMobile: true, pane: 'chat', beside: false })).toBe(true);
  });
});
