/** The player's desk: what lies on their shelf, their cards, their own name card, and picking a character. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, waitFor, act } from '@testing-library/preact';
import ready from '../content/ready-characters.json';

vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => null }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('textarea', { 'aria-label': 'Message' }) }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null, openDoc: () => {} }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/NewEntityMenu.jsx', () => ({ openNewMenu: vi.fn() }));
vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => h('div', null, props.children), horizontalListSortingStrategy: vi.fn(), verticalListSortingStrategy: vi.fn(),
}));

const { TableShell } = await import('../ui/table/TableShell.jsx');
const { activeMapIdSignal, charactersSignal, guidesSignal, guideProgressSignal, initiativeSignal, tokensSignal } = await import('../state/signals.js');
const { fullSheetOpenSignal } = await import('../state/ui-signals.js');
const { GUIDE_AREAS } = await import('../utils/constants.js');

const ruleset = JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/dnd5e.json`, 'utf8'));
const ME = '@me:m';
const MAP = { id: 'm-1', name: 'Crypt' };
const MARA = {
  id: 'c-1', type: 'pc', name: 'Mara', class_level: 'Rogue 5', player_user_id: ME, hp_current: 9, hp_max: 12, attributes: { dex: 14 },
  actions: [{ name: 'Axe', attack_bonus: 5, damage: '1d8+3' }],
};
const KESS = { ...MARA, id: 'c-2', name: 'Kess', player_user_id: '@kess:m' };

/** @param {{ characters?: any[], map?: any, turnOf?: string | null, campaign?: boolean }} [opts] */
function mount({ characters = [MARA, KESS], map = MAP, turnOf = null, campaign = true } = {}) {
  const tokens = new Map([
    ['t-mara', { id: 't-mara', name: 'Mara', sheet_id: 'c-1', owner_user_id: ME, map_id: 'm-1' }],
    ['t-kess', { id: 't-kess', name: 'Kess', sheet_id: 'c-2', owner_user_id: '@kess:m', map_id: 'm-1' }],
  ]);
  const order = [{ token_id: 't-kess', name: 'Kess' }, { token_id: 't-mara', name: 'Mara' }];
  const initiative = turnOf ? { active: true, round: 1, order, current_index: order.findIndex((e) => e.token_id === turnOf) } : { active: false, order: [] };
  const byId = new Map(characters.map((c) => [c.id, c]));
  charactersSignal.value = byId; tokensSignal.value = tokens; initiativeSignal.value = initiative; activeMapIdSignal.value = map?.id ?? null;
  const state = /** @type {any} */ ({
    isGM: () => false, canDraw: () => true, map, tokens, initiative, characters: byId, npcs: new Map(), items: new Map(), spells: new Map(), fog: {}, powerLevels: {},
    maps: new Map([[MAP.id, MAP]]), handouts: new Map(), pages: new Map(), roomMembers: [{ userId: ME }], selectedToken: null,
    getCurrentCharacter: () => null, canEditEntity: (c) => c.player_user_id === ME, isTokenVisibleToPlayer: () => true,
    widgetManager: { userId: ME, roomId: '!r:m' }, yjs: { settingsMap: new Map(campaign ? [['', {}]] : []) },
    settings: { name: 'Thursday group', system: 'dnd5e', systemConfig: ruleset },
    updateCharacter: vi.fn(async (id, c) => { byId.set(id, c); charactersSignal.value = new Map(byId); }),
  });
  const ui = /** @type {any} */ ({
    state, widgetManager: state.widgetManager, activityLog: [], _isMyCombatTurn: () => turnOf === 't-mara', _toast: vi.fn(), _log: vi.fn(),
    switchTab: vi.fn(), selectCharacterById: vi.fn(), showCharacterWizard: vi.fn(), claimCharacter: vi.fn(), setDrawTool: vi.fn(),
    _showAttackModal: vi.fn(), _deriveCharacterSaves: () => ({}), chat: { announceMessage: vi.fn(async () => true) },
  });
  const view = render(h(TableShell, { ui }));
  const q = (sel) => /** @type {HTMLElement} */ (view.container.querySelector(sel));
  const words = () => [...view.container.querySelectorAll('.shelf__name')].map((b) => b.textContent);
  const thing = (id) => q(`.shelf [data-thing="${id}"]`);
  const opened = () => q('.open-thing')?.getAttribute('aria-label') ?? null;
  return { ui, q, words, thing, opened, ...view };
}
const press = (el) => { el.focus(); fireEvent.click(el); };

/** A running guide that has opened every area but one. */
function lock(area) {
  const beat = { id: 'b1', title: 'One', text: '', unlocks: GUIDE_AREAS.filter((a) => a !== area), checks: [], choices: [] };
  guidesSignal.value = new Map([['g1', { id: 'g1', name: 'Intro', pace: 'self', disclosure: true, beats: [beat] }]]);
  const place = { beat_id: 'b1', done: [], active: true };
  guideProgressSignal.value = new Map([['g1', place], [`g1:${ME}`, place]]);
}

const NOTICE_SEEN = 'vtt:readable-notice-seen:!r:m::@me:m';
beforeEach(() => { localStorage.clear(); localStorage.setItem(NOTICE_SEEN, '1'); });
afterEach(() => {
  act(() => { cleanup(); });
  charactersSignal.value = new Map(); tokensSignal.value = new Map(); activeMapIdSignal.value = null;
  initiativeSignal.value = { active: false, order: [] };
  guidesSignal.value = new Map(); guideProgressSignal.value = new Map();
  fullSheetOpenSignal.value = false;
});

describe('the privacy notice', () => {
  it('comes before the characters to pick from, on the shelf too', () => {
    localStorage.removeItem(NOTICE_SEEN);
    const { opened, words } = mount({ characters: [] });
    expect(opened()).toBeNull();
    expect(words()).not.toContain('Choose a character');
    cleanup();
    localStorage.setItem(NOTICE_SEEN, '1');
    expect(mount({ characters: [] }).opened()).toBe('Choose a character');
  });
});

describe('the shelf of a player', () => {
  it('holds their cards, the people, the tools, their sheet and the guide', () => {
    expect(mount().words()).toEqual(['Cards', 'People', 'Map tools', 'Sheet', 'Guide']);
  });

  it('opens their own sheet', () => {
    const { ui, thing } = mount();
    press(thing('sheet'));
    expect(ui.selectCharacterById).toHaveBeenCalledWith('c-1');
  });

  it('opens the cards, which play from there', () => {
    const { ui, thing, opened, q } = mount();
    const cardIn = (find) => find('.open-thing .hand-line__play');
    press(thing('cards'));
    expect(opened()).toBe('Cards');
    expect(q('.seat')).toBeNull();
    fireEvent.click(cardIn(q));
    expect(ui._showAttackModal).toHaveBeenCalledWith('t-mara', expect.objectContaining({ name: 'Axe' }));
    press(thing('cards'));
    expect(opened()).toBeNull();
    expect(document.activeElement).toBe(thing('cards'));
  });

  it('has no cards and no sheet while a guide keeps the sheet back', () => {
    lock('sheet');
    const { words, q } = mount();
    expect(words()).toEqual(['Map tools', 'Guide']);
    expect(q('.name-card__actions')).toBeNull();
  });

  it('has no map tools while a guide keeps the maps back', () => {
    lock('maps');
    expect(mount().words()).toEqual(['Cards', 'People', 'Sheet', 'Guide']);
  });
});

describe('their own name card', () => {
  const large = (c) => [...c.querySelectorAll('.name-card[data-large="true"] .name-card__name')].map((n) => n.textContent);

  it('is the large one while someone else has the turn, and holds their cards', () => {
    const { container, q } = mount({ turnOf: 't-kess' });
    expect(large(container)).toEqual(['Mara']);
    expect(q('[aria-current="true"] .name-card__name').textContent).toBe('Kess');
    expect(q('.name-card[data-large="true"] .name-card__action').dataset.state).toBe('sunk');
  });

  it('is the large one outside a fight too', () => {
    expect(large(mount().container)).toEqual(['Mara']);
  });

  it('leaves the large form to the turn for someone without a character', () => {
    expect(large(mount({ characters: [KESS], turnOf: 't-kess' }).container)).toEqual(['Kess']);
  });
});

describe('picking a character', () => {
  const name = ready.dnd5e[0].name;

  it('is open on arrival without taking the focus, and closes with a character', async () => {
    const { thing, opened, findByRole, words } = mount({ characters: [] });
    expect(opened()).toBe('Choose a character');
    expect(words()[0]).toBe('Choose a character');
    expect(document.activeElement).toBe(document.body);
    press(await findByRole('button', { name: new RegExp(`^${name}`) }));
    await waitFor(() => expect(opened()).toBeNull());
    expect(thing('cards').textContent).toBe('Cards');
    expect(document.activeElement).toBe(thing('cards'));
  });

  it('leaves the focus with a player who is typing', async () => {
    const { ui, opened, getByRole } = mount({ characters: [] });
    getByRole('textbox', { name: 'Message' }).focus();
    await act(async () => { await ui.state.updateCharacter('c-1', MARA); });
    expect(opened()).toBeNull();
    expect(document.activeElement).toBe(getByRole('textbox', { name: 'Message' }));
  });

  it.each([['Just watch', /^Just watch/], ['the close button', 'Close Choose a character']])('goes away on %s, and comes back from the shelf', (_how, button) => {
    const { opened, thing, getByRole, q } = mount({ characters: [] });
    press(getByRole('button', { name: button }));
    expect(opened()).toBeNull();
    expect(document.activeElement).toBe(thing('cards'));
    press(thing('cards'));
    expect(opened()).toBe('Choose a character');
    expect(document.activeElement).toBe(q('.open-thing'));
  });

  it('steps aside for the map tools', () => {
    const { opened, thing } = mount({ characters: [] });
    press(thing('tools'));
    expect(opened()).toBe('Map tools');
    press(thing('tools'));
    expect(opened()).toBeNull();
  });

  it('stays open under a sheet lock, since a check needs a character', () => {
    lock('sheet');
    expect(mount({ characters: [] }).opened()).toBe('Choose a character');
  });

  it('is not offered in a plain chat room, where a card would write campaign data', () => {
    const { opened, words } = mount({ characters: [], campaign: false });
    expect(opened()).toBeNull();
    expect(words()).not.toContain('Choose a character');
  });
});
