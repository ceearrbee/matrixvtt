/**
 * The Classic look under a guide with disclosure: each area's entry component
 * is gone while the area is locked, and nothing else changes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import './helpers/classic-look.js';

vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/Header.jsx', () => ({ Header: () => h('div', { 'data-stub': 'header' }) }));
vi.mock('../ui/composer/ChatCluster.jsx', () => ({ ChatCluster: () => h('div', { 'data-stub': 'chat' }) }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => h('div', { 'data-stub': 'initiative' }) }));
vi.mock('../ui/YourTurnBanner.jsx', () => ({ YourTurnBanner: () => h('div', { 'data-stub': 'your-turn' }) }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/LeftIndex.jsx', () => ({ LeftIndex: () => h('div', { 'data-stub': 'left-index' }) }));
vi.mock('../ui/mode-registry.js', async (orig) => ({
  ...(await orig()),
  railFor: (phase) => () => h('div', { 'data-stub': `rail-${phase}` }),
}));
vi.mock('../ui/sync/DebugBar.jsx', () => ({ DebugBar: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/tour/Tour.jsx', () => ({ TourHost: () => null }));
vi.mock('../ui/FirstUseHints.jsx', () => ({ FirstUseHints: () => null }));

const { App } = await import('../ui/App.jsx');
const { DiceBar } = await import('../ui/DiceBar.jsx');
const { IconRail } = await import('../ui/IconRail.jsx');
const { LeftIndex } = await vi.importActual('../ui/LeftIndex.jsx');
const { Letters } = await import('../ui/table/Letters.jsx');
const { guidesSignal, guideProgressSignal, handoutsSignal } = await import('../state/signals.js');
const { openIconRailDrawerSignal, companionCollapsedSignal } = await import('../state/ui-signals.js');
const { GUIDE_AREAS, ICON_RAIL_DRAWERS } = await import('../utils/constants.js');

function lockExcept(open = []) {
  const g = { id: 'g1', name: 'Intro', pace: 'gm', disclosure: true, beats: [{ id: 'b1', title: 'One', text: '', unlocks: open, checks: [], choices: [] }] };
  guidesSignal.value = new Map([['g1', g]]);
  guideProgressSignal.value = new Map([['g1', { beat_id: 'b1', done: [], active: true }]]);
}

const makeUi = (isGM = false) => /** @type {any} */ ({
  state: {
    isGM: () => isGM, map: { id: 'm-1' }, initiative: { active: true, order: [] }, handouts: new Map(), pages: new Map(),
    npcs: new Map(), items: new Map(), maps: new Map(), settings: { systemConfig: { dice: { check: '1d20' } } },
  },
  widgetManager: { userId: '@me:m', roomId: '!r:m', isAppClient: true },
  activityLog: [],
});

const others = (area) => GUIDE_AREAS.filter((a) => a !== area);
const q = (c, sel) => c.querySelector(sel);

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  guidesSignal.value = new Map();
  guideProgressSignal.value = new Map();
  handoutsSignal.value = new Map();
  openIconRailDrawerSignal.value = null;
  companionCollapsedSignal.value = false;
  localStorage.clear();
});

describe('Classic look locks, in the shell', () => {
  const shell = () => render(h(App, { ui: makeUi() })).container;

  it('shows the map, turn order and right rail when nothing is locked', () => {
    const c = shell();
    for (const sel of ['[data-stub="map"]', '[data-stub="initiative"]', '[data-stub="your-turn"]', '[data-stub^="rail-"]']) expect(q(c, sel)).not.toBeNull();
  });

  it('takes the map, with its turn order, away while maps are locked', () => {
    lockExcept(others('maps'));
    const c = shell();
    expect(q(c, '[data-stub="map"]')).toBeNull();
    expect(q(c, '.almanac-map')).toBeNull();
    expect(q(c, '[data-stub="log"]')).not.toBeNull();
  });

  it('takes the turn order away while combat is locked, and keeps the map', () => {
    lockExcept(others('combat'));
    const c = shell();
    expect(q(c, '[data-stub="initiative"]')).toBeNull();
    expect(q(c, '[data-stub="your-turn"]')).toBeNull();
    expect(q(c, '[data-stub="map"]')).not.toBeNull();
  });

  it('takes the right rail away and folds its column while the sheet is locked', () => {
    lockExcept(others('sheet'));
    const c = shell();
    expect(q(c, '[data-stub^="rail-"]')).toBeNull();
    expect(q(c, '.shell').dataset.companionCollapsed).toBe('true');
  });

  it('shows the guide card for the running guide', () => {
    lockExcept(GUIDE_AREAS);
    expect(q(shell(), '.guide-card')).not.toBeNull();
  });
});

describe('Classic look locks, in the composer', () => {
  const bar = () => render(h(DiceBar, { ui: makeUi() })).container;

  it('hides the dice and keeps the message box while dice are locked', () => {
    lockExcept(others('dice'));
    const c = bar();
    expect(q(c, '[data-dice-strip-toggle]')).toBeNull();
    expect(q(c, '[data-stub="chat"]')).not.toBeNull();
  });

  it('hides the message box and keeps the dice while chat is locked', () => {
    lockExcept(others('chat'));
    const c = bar();
    expect(q(c, '[data-dice-strip-toggle]')).not.toBeNull();
    expect(q(c, '[data-stub="chat"]')).toBeNull();
  });

  it('is gone when both are locked', () => {
    lockExcept(['sheet']);
    expect(q(bar(), '.dice-bar')).toBeNull();
  });

  it('is only a message box with dice: false, which a chat lock empties', () => {
    lockExcept(others('chat'));
    expect(q(render(h(DiceBar, { ui: makeUi(), dice: false })).container, '.dice-bar')).toBeNull();
  });
});

describe('Classic look locks, in the journal', () => {
  it('drops Journal from the icon rail while handouts are locked, and shuts its drawer', () => {
    openIconRailDrawerSignal.value = ICON_RAIL_DRAWERS.JOURNAL;
    lockExcept(others('handouts'));
    const c = render(h(IconRail, { ui: makeUi() })).container;
    expect(q(c, `[data-drawer="${ICON_RAIL_DRAWERS.JOURNAL}"]`)).toBeNull();
    expect(q(c, '.icon-rail__drawer')).toBeNull();
    expect(q(c, `[data-drawer="${ICON_RAIL_DRAWERS.SCENES}"]`)).not.toBeNull();
  });

  it('drops the Journal section from the expanded index while handouts are locked', () => {
    lockExcept(others('handouts'));
    const c = render(h(LeftIndex, { ui: makeUi() })).container;
    expect(q(c, '[data-section="journal"]')).toBeNull();
    expect(q(c, '[data-section="scenes"]')).not.toBeNull();
  });

  it('keeps folded letters off the table while handouts are locked', () => {
    handoutsSignal.value = new Map([['h-1', { id: 'h-1', title: 'Note', content: 'x', given_to: '@me:m' }]]);
    const ui = makeUi();
    expect(q(render(h(Letters, { ui })).container, '.letter')).not.toBeNull();
    cleanup();
    lockExcept(others('handouts'));
    expect(q(render(h(Letters, { ui })).container, '.letter')).toBeNull();
  });
});
