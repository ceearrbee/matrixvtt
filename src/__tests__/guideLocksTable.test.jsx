/**
 * The Table look under a guide with disclosure: each area's entry component
 * is gone while the area is locked, and nothing else changes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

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
vi.mock('../ui/keyboard-help.js', () => ({ showKeyboardHelp: vi.fn() }));
vi.mock('../ui/NewEntityMenu.jsx', () => ({ openNewMenu: vi.fn() }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => h('aside', { 'data-stub': 'companion' }) }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/DrawToolbar.jsx', () => ({ DrawToolbar: () => h('div', { 'data-stub': 'tools' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('div', { 'data-stub': 'composer' }) }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => h('div', { 'data-stub': 'initiative' }) }));
vi.mock('../ui/index-sections.js', () => ({
  ScenesDrawer: () => h('div', { 'data-stub': 'scenes' }),
  JournalDrawer: () => h('div', { 'data-stub': 'journal' }),
}));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null, openDoc: () => {} }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));

const { Seat } = await import('../ui/table/Seat.jsx');
const { TableShell } = await import('../ui/table/TableShell.jsx');
const { initiativeSignal, charactersSignal, tokensSignal, activeMapIdSignal, guidesSignal, guideProgressSignal } = await import('../state/signals.js');
const { viewAsPlayerSignal, companionCollapsedSignal } = await import('../state/ui-signals.js');
const { GUIDE_AREAS } = await import('../utils/constants.js');

const ruleset = () => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/dnd5e.json`, 'utf8'));
const MARA = { id: 'c-1', type: 'pc', name: 'Mara', player_user_id: '@me:m', hp_current: 9, hp_max: 12, attributes: { str: 16 } };
const MAP = { id: 'm-1', name: 'Crypt' };

/** A guide on its first beat that unlocks `open` and nothing else. Self-paced, so a GM is locked too. */
function lockExcept(open = [], pace = 'self') {
  const g = { id: 'g1', name: 'Intro', pace, disclosure: true, beats: [{ id: 'b1', title: 'One', text: '', unlocks: open, checks: [], choices: [] }] };
  guidesSignal.value = new Map([['g1', g]]);
  const place = { beat_id: 'b1', done: [], active: true };
  guideProgressSignal.value = new Map([['g1', place], ['g1:@me:m', place]]);
}

function makeUi({ isGM = false, fighting = true } = {}) {
  const tokens = new Map([
    ['t-mara', { id: 't-mara', name: 'Mara', sheet_id: 'c-1', owner_user_id: '@me:m', map_id: 'm-1' }],
    ['t-rat', { id: 't-rat', name: 'Rat', owner_user_id: '@gm:m', map_id: 'm-1' }],
  ]);
  const initiative = fighting
    ? { active: true, round: 1, current_index: 0, order: [{ token_id: 't-rat', name: 'Rat' }, { token_id: 't-mara', name: 'Mara' }] }
    : { active: false, order: [] };
  initiativeSignal.value = initiative;
  charactersSignal.value = new Map([[MARA.id, MARA]]);
  tokensSignal.value = tokens;
  activeMapIdSignal.value = MAP.id;
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM, tokens, initiative, characters: charactersSignal.value, npcs: new Map(), items: new Map(), spells: new Map(),
      maps: new Map([[MAP.id, MAP]]), map: MAP, handouts: new Map(), pages: new Map(), fog: {}, selectedToken: null, roomMembers: [],
      getCurrentCharacter: () => null, canEditEntity: (c) => isGM || c.player_user_id === '@me:m',
      widgetManager: { userId: '@me:m' }, settings: { systemConfig: ruleset(), name: 'Table' },
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m' }, activityLog: [],
    _isMyCombatTurn: () => false, nextTurn: vi.fn(), rollDice: vi.fn(), patchEntity: vi.fn(), switchTab: vi.fn(),
  });
}

function reset() {
  cleanup();
  initiativeSignal.value = { active: false, order: [] };
  charactersSignal.value = new Map();
  tokensSignal.value = new Map();
  activeMapIdSignal.value = null;
  guidesSignal.value = new Map();
  guideProgressSignal.value = new Map();
  viewAsPlayerSignal.value = false;
  companionCollapsedSignal.value = false;
}

const others = (area) => GUIDE_AREAS.filter((a) => a !== area);
const q = (c, sel) => c.querySelector(sel);

describe('Table look locks, at your place', () => {
  beforeEach(reset);
  afterEach(reset);
  const seat = (opts) => render(h(Seat, { ui: makeUi(opts) })).container;

  it('shows the dice tray, sheet, hand and turn marker when nothing is locked', () => {
    const c = seat();
    for (const sel of ['.dice-tray', '.sheet-card', '.hand', '.turn-marker']) expect(q(c, sel)).not.toBeNull();
  });

  it('hides the dice tray while dice are locked, and only that', () => {
    lockExcept(others('dice'));
    const c = seat();
    expect(q(c, '.dice-tray')).toBeNull();
    expect(q(c, '.sheet-card')).not.toBeNull();
    expect(q(c, '.turn-marker')).not.toBeNull();
  });

  it('hides the sheet card and the hand while the sheet is locked', () => {
    lockExcept(others('sheet'));
    const c = seat();
    expect(q(c, '.sheet-card')).toBeNull();
    expect(q(c, '.hand')).toBeNull();
    expect(q(c, '.dice-tray')).not.toBeNull();
  });

  it('hides the turn marker while combat is locked', () => {
    lockExcept(others('combat'));
    expect(q(seat(), '.turn-marker')).toBeNull();
  });

  it('shows a GM the dice of a gm-paced guide, and hides them from a GM looking as a player', () => {
    lockExcept(others('dice'), 'gm');
    expect(q(seat({ isGM: true }), '.dice-tray')).not.toBeNull();
    cleanup();
    viewAsPlayerSignal.value = true;
    expect(q(seat({ isGM: true }), '.dice-tray')).toBeNull();
  });
});

describe('Table look locks, in the shell', () => {
  beforeEach(reset);
  afterEach(reset);
  const shell = (opts) => render(h(TableShell, { ui: makeUi(opts) })).container;

  it('puts the map and its edge folder down when nothing is locked', () => {
    const c = shell();
    expect(q(c, '[data-stub="map"]')).not.toBeNull();
    expect(q(c, '.edge-folder')).not.toBeNull();
    expect(q(c, '.notebook').dataset.open).toBe('false');
  });

  it('takes the map away while maps are locked, and opens the notebook in the middle', () => {
    lockExcept(others('maps'));
    const c = shell();
    expect(q(c, '[data-stub="map"]')).toBeNull();
    expect(q(c, '.edge-folder')).toBeNull();
    expect(q(c, '.notebook').dataset.open).toBe('true');
  });

  it('hides the journal while handouts are locked, and keeps the scenes', () => {
    lockExcept(others('handouts'));
    const c = shell();
    expect(q(c, '[data-stub="journal"]')).toBeNull();
    expect(q(c, '[data-stub="scenes"]')).not.toBeNull();
  });

  it('hides the turn order while combat is locked', () => {
    expect(q(shell(), '[data-stub="initiative"]')).not.toBeNull();
    cleanup();
    lockExcept(others('combat'));
    expect(q(shell(), '[data-stub="initiative"]')).toBeNull();
  });

  it('takes the Fight tab off the GM folder while combat is locked', () => {
    const tabs = (c) => [...c.querySelectorAll('.edge-folder [role="tab"]')].map((t) => t.textContent);
    expect(tabs(shell({ isGM: true }))).toContain('Fight');
    cleanup();
    lockExcept(others('combat'));
    expect(tabs(shell({ isGM: true }))).not.toContain('Fight');
  });

  it('shows the guide card for the running guide', () => {
    lockExcept(others('none'));
    expect(q(shell(), '.guide-card')).not.toBeNull();
  });
});
