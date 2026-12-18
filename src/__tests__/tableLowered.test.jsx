/** Lowering your place: the map grows, and one button brings the place back. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';

vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/DrawToolbar.jsx', () => ({ DrawToolbar: () => null }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => null }));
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
const { activeMapIdSignal } = await import('../state/signals.js');

const MARA = { id: 'c-1', type: 'pc', name: 'Mara', attributes: { dex: 14 }, player_user_id: '@me:m' };
const RULESET = { attributes: [{ key: 'dex', label: 'Dexterity' }], character_sheet: { sections: [{ kind: 'attributes', light: true }] } };
const MAP = { id: 'm-1', name: 'Crypt' };

function mount({ isGM = false, map = /** @type {any} */ (MAP), characters = [MARA] } = {}) {
  const widgetManager = { userId: '@me:m', roomId: '!r:m' };
  const state = /** @type {any} */ ({
    isGM: () => isGM, map, widgetManager, initiative: { active: false, order: [] }, tokens: new Map(), fog: {},
    characters: new Map(characters.map((c) => [c.id, c])), npcs: new Map(), handouts: new Map(), pages: new Map(), items: new Map(), spells: new Map(),
    maps: new Map(map ? [[map.id, map]] : []), settings: { name: 'Thursday group', systemConfig: RULESET }, roomMembers: [],
    selectedToken: null, getCurrentCharacter: () => null, canEditEntity: () => true,
  });
  activeMapIdSignal.value = map?.id ?? null;
  const ui = /** @type {any} */ ({ state, widgetManager, switchTab: vi.fn(), _isMyCombatTurn: () => false });
  const view = render(h(TableShell, { ui }));
  return { ...view, low: () => /** @type {HTMLElement} */ (view.container.querySelector('.table-surface')).dataset.low };
}

/** A window of this width, for queries of the form (min-width: a) and (max-width: b). */
function mountAt(width, options = {}) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: [...query.matchAll(/(min|max)-width: (\d+)px/g)].every(([, end, px]) => (end === 'min' ? width >= +px : width <= +px)),
    addEventListener: () => {}, removeEventListener: () => {},
  }));
  return mount(options);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  activeMapIdSignal.value = null;
});

describe('lowering your place', () => {
  it('lowers and raises a player’s cards', () => {
    const { low, getByRole } = mountAt(1280);
    expect(low()).toBe('false');
    fireEvent.click(getByRole('button', { name: 'Lower' }));
    expect(low()).toBe('true');
    fireEvent.click(getByRole('button', { name: 'Raise' }));
    expect(low()).toBe('false');
  });

  it('lowers the GM’s screen', () => {
    const { low, getByRole } = mountAt(1280, { isGM: true });
    fireEvent.click(getByRole('button', { name: 'Lower screen' }));
    expect(low()).toBe('true');
    expect(getByRole('button', { name: 'Raise screen' })).toBeTruthy();
  });

  it('starts lowered in a window 769 to 1099 px wide, and Raise still works', () => {
    const { low, getByRole } = mountAt(900);
    expect(low()).toBe('true');
    fireEvent.click(getByRole('button', { name: 'Raise' }));
    expect(low()).toBe('false');
  });

  it('stays raised while a player picks a character, since the cards would be cut off', () => {
    const { low, queryByRole } = mountAt(900, { characters: [] });
    expect(low()).toBe('false');
    expect(queryByRole('button', { name: 'Raise' })).toBeNull();
    expect(queryByRole('button', { name: 'Lower' })).toBeNull();
  });

  it('lets a player who chose to just watch lower and raise as before', () => {
    const { low, getByRole } = mountAt(900, { characters: [] });
    fireEvent.click(getByRole('button', { name: /^Just watch/ }));
    expect(low()).toBe('true');
    fireEvent.click(getByRole('button', { name: 'Raise' }));
    expect(low()).toBe('false');
  });

  it.each([769, 1099])('counts %i px as that width', (width) => expect(mountAt(width).low()).toBe('true'));
  it('starts raised from 1100 px', () => expect(mountAt(1100).low()).toBe('false'));

  it('is not offered with the book open, which has no map to grow', () => {
    const { low, queryByRole } = mount({ map: null });
    expect(queryByRole('button', { name: 'Lower' })).toBeNull();
    expect(low()).toBe('false');
  });
});
