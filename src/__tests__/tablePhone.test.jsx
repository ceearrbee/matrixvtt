/** The Table look on a phone: three panes, the status line, map tools, and the screen that steps aside. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, act, within } from '@testing-library/preact';

vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/DrawToolbar.jsx', () => ({ DrawToolbar: () => h('div', { 'data-stub': 'tools' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => null }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => null }));
vi.mock('../ui/KnockRequests.jsx', () => ({ KnockRequests: () => null }));
vi.mock('../ui/keyboard-help.js', () => ({ showKeyboardHelp: vi.fn() }));
vi.mock('../ui/NewEntityMenu.jsx', () => ({ openNewMenu: vi.fn() }));

const { TableShell } = await import('../ui/table/TableShell.jsx');
const { trackSummary } = await import('../ui/table/seat.js');
const { isChatShowing } = await import('../ui/phone-dock.js');
const { activeMapIdSignal, settingsSignal, initiativeSignal, tokensSignal } = await import('../state/signals.js');
const { activeMapToolSignal, mobilePaneSignal, mobilePaneChosenSignal } = await import('../state/ui-signals.js');

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const MARA = { id: 'c-1', type: 'pc', name: 'Mara', attributes: { dex: 14 }, hp_current: 9, hp_max: 12, player_user_id: '@me:m' };
const TOKEN = { id: 't-mara', name: 'Mara', sheet_id: 'c-1', owner_user_id: '@me:m', map_id: 'm-1', conditions: [] };
const MAP = { id: 'm-1', name: 'Crypt' };

/** @param {{ isGM?: boolean, map?: any, token?: object, entry?: object }} [opts] */
function mount({ isGM = false, map = MAP, token = {}, entry } = {}) {
  const widgetManager = { userId: '@me:m', roomId: '!r:m' };
  const initiative = entry
    ? { active: true, round: 1, current_index: 0, order: [{ token_id: 't-mara', name: 'Mara', ...entry }] }
    : { active: false, order: [] };
  const tokens = new Map([['t-mara', { ...TOKEN, ...token }]]);
  const state = /** @type {any} */ ({
    isGM: () => isGM, map, widgetManager, initiative, tokens, fog: {}, isTokenVisibleToPlayer: () => true,
    characters: new Map([['c-1', MARA]]), npcs: new Map(), handouts: new Map(), pages: new Map(), items: new Map(), spells: new Map(),
    maps: new Map(map ? [[map.id, map]] : []), settings: { name: 'Thursday group', systemConfig: ruleset('dnd5e') }, roomMembers: [],
    selectedToken: null, getCurrentCharacter: () => null, canEditEntity: () => true,
  });
  activeMapIdSignal.value = map?.id ?? null;
  initiativeSignal.value = initiative;
  tokensSignal.value = tokens;
  const ui = /** @type {any} */ ({
    state, widgetManager, switchTab: vi.fn(), _isMyCombatTurn: () => !isGM, setDrawTool: vi.fn(),
    mapRenderer: { showConditionDialog: vi.fn(), removeCondition: vi.fn(), fitToViewport: vi.fn() },
  });
  const view = render(h(TableShell, { ui }));
  const surface = /** @type {HTMLElement} */ (view.container.querySelector('.table-surface'));
  return { ui, surface, ...view };
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query) => ({ matches: query.includes('max-width: 768px'), addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  activeMapIdSignal.value = null;
  activeMapToolSignal.value = 'pointer';
  mobilePaneSignal.value = 'chat';
  mobilePaneChosenSignal.value = false;
  initiativeSignal.value = { active: false, order: [] };
  tokensSignal.value = new Map();
});

describe('panes', () => {
  it('renames the last pane when the role arrives after the first render', () => {
    const { ui, getByRole } = mount({ isGM: true });
    const nav = within(getByRole('navigation', { name: 'Main views' }));
    expect(nav.getByRole('button', { name: 'Screen' })).toBeTruthy();
    ui.state.isGM = () => false;
    act(() => { settingsSignal.value = { ...settingsSignal.value }; });
    expect(nav.getByRole('button', { name: 'Sheet' })).toBeTruthy();
  });

  it('starts on Table and moves to Book and Sheet', () => {
    const { surface, getByRole } = mount();
    const nav = within(getByRole('navigation', { name: 'Main views' }));
    expect(surface.dataset.pane).toBe('table');
    fireEvent.click(nav.getByRole('button', { name: 'Book' }));
    expect(surface.dataset.pane).toBe('book');
    fireEvent.click(nav.getByRole('button', { name: 'Sheet' }));
    expect(surface.dataset.pane).toBe('mine');
    expect(nav.getByRole('button', { name: 'Sheet' }).getAttribute('aria-current')).toBe('page');
  });

  it('calls the GM’s pane Screen', () => {
    expect(mount({ isGM: true }).getByRole('button', { name: 'Screen' })).toBeTruthy();
  });

  it('keeps the book to one page at a time, map or no map', () => {
    const { container } = mount({ map: null });
    expect(/** @type {HTMLElement} */ (container.querySelector('[data-page="journal"]')).hidden).toBe(true);
    expect(/** @type {HTMLElement} */ (container.querySelector('[data-page="story"]')).hidden).toBe(false);
  });
});

describe('map tools', () => {
  it('stay behind one button, with no folder', () => {
    const { container, getByRole } = mount({ isGM: true });
    expect(container.querySelector('.edge-folder')).toBeNull();
    expect(getByRole('button', { name: 'Map tools' })).toBeTruthy();
  });
});

describe('status line', () => {
  it('shows hit points and what is left of the turn', () => {
    const { getByRole } = mount({ entry: { action_used: true } });
    expect(getByRole('button', { name: 'HP 9 of 12. Open the sheet' })).toBeTruthy();
    expect(getByRole('img', { name: 'Left this turn: Bonus Action, Reaction' })).toBeTruthy();
  });

  it('opens the sheet from the hit points', () => {
    const { surface, getByRole } = mount();
    fireEvent.click(getByRole('button', { name: /Open the sheet/ }));
    expect(surface.dataset.pane).toBe('mine');
  });

  it('adds a condition, and counts several', () => {
    const { ui, container } = mount();
    const line = () => within(/** @type {HTMLElement} */ (container.querySelector('.phone-line')));
    fireEvent.click(line().getByRole('button', { name: 'Add condition' }));
    expect(ui.mapRenderer.showConditionDialog).toHaveBeenCalledWith('t-mara');
    cleanup();
    const two = mount({ token: { conditions: ['prone', 'poisoned'] } });
    expect(within(/** @type {HTMLElement} */ (two.container.querySelector('.phone-line'))).getByRole('button', { name: '2 conditions' })).toBeTruthy();
  });

  it('lowers the cards', () => {
    const { surface, getByRole } = mount();
    fireEvent.click(getByRole('button', { name: 'Lower your cards' }));
    expect(surface.dataset.low).toBe('true');
    expect(getByRole('button', { name: 'Raise your cards' })).toBeTruthy();
  });
});

describe('map tools', () => {
  it('open from one button and close once a tool is picked', () => {
    const { container, getByRole } = mount();
    const rail = /** @type {HTMLElement} */ (container.querySelector('.table-rail'));
    const button = getByRole('button', { name: 'Map tools' });
    expect(rail.dataset.open).toBe('false');
    fireEvent.click(button);
    expect(rail.dataset.open).toBe('true');
    act(() => { activeMapToolSignal.value = 'measure'; });
    expect(rail.dataset.open).toBe('false');
  });

  it('lower the GM’s screen while a tool is in hand', () => {
    const { surface } = mount({ isGM: true });
    expect(surface.dataset.low).toBe('false');
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(surface.dataset.low).toBe('true');
    act(() => { activeMapToolSignal.value = 'pointer'; });
    expect(surface.dataset.low).toBe('false');
  });
});

describe('the screen while a tool is in hand', () => {
  it('has no Raise button, since the screen stays down until the tool is put away', () => {
    const { queryByRole } = mount({ isGM: true });
    expect(queryByRole('button', { name: 'Lower screen' })).toBeTruthy();
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(queryByRole('button', { name: 'Raise screen' })).toBeNull();
    expect(queryByRole('button', { name: 'Lower screen' })).toBeNull();
    act(() => { activeMapToolSignal.value = 'pointer'; });
    expect(queryByRole('button', { name: 'Lower screen' })).toBeTruthy();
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
