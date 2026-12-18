/**
 * The your-turn banner mounts over the map in every phase.
 *
 * It sits next to the initiative strip inside `.almanac-map`, so a
 * player sees it whether the right rail shows Combat or not.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import './helpers/classic-look.js';

// dnd-kit is mocked in many existing initiative tests; replicate that
// here so InitiativeBar can render without a real DOM-drag harness.
vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/Header.jsx', () => ({ Header: () => h('div', { 'data-stub': 'header' }) }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('div', { 'data-stub': 'dice' }) }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => h('div', { 'data-stub': 'companion' }) }));
vi.mock('../ui/LeftIndex.jsx', () => ({ LeftIndex: () => h('div', { 'data-stub': 'left-index' }) }));
vi.mock('../ui/SuggestedModeBanner.jsx', () => ({ SuggestedModeBanner: () => null }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/ChannelsRail.jsx', () => ({ ChannelsRail: () => h('div', { 'data-stub': 'channels' }) }));
vi.mock('../ui/sync/DebugBar.jsx', () => ({ DebugBar: () => h('div', { 'data-stub': 'debug' }) }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => h('div', { 'data-stub': 'docs' }) }));
// dnd-kit gets stubbed so InitiativeBar can render without a real
// drag harness.
vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  MouseSensor: {}, TouchSensor: {},
  KeyboardSensor: {},
  closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  sortableKeyboardCoordinates: vi.fn(),
  verticalListSortingStrategy: vi.fn(),
  horizontalListSortingStrategy: vi.fn(),
}));

const { App } = await import('../ui/App.jsx');
const { tablePhaseSignal } = await import('../state/ui-signals.js');
const { initiativeSignal } = await import('../state/signals.js');
const { UI_MODES } = await import('../utils/constants.js');

const order = [
  { id: 'e1', name: 'Aria', token_id: 't1' },
  { id: 'e2', name: 'Brox', token_id: 't2' },
];

function makeUi(currentIndex) {
  const initiative = { active: true, round: 3, current_index: currentIndex, order };
  initiativeSignal.value = initiative;
  return /** @type {any} */ ({
    state: {
      isGM: () => false,
      tokens: new Map([
        ['t1', { owner_user_id: '@me:m' }],
        ['t2', { owner_user_id: '@gm:m' }],
      ]),
      settings: { name: 'r', systemConfig: {}, gm_user_ids: ['@gm:m'] },
      initiative,
      fog: { mode: null, revealed: [] },
      isTokenVisibleToPlayer: () => true,
      widgetManager: { userId: '@me:m' },
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m', canLeave: false },
    _debugMode: false,
    _isMyCombatTurn: () => false,
    nextTurn: vi.fn(),
    reorderInitiative: vi.fn(),
  });
}

describe('YourTurnBanner mount', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
  });

  it.each([UI_MODES.COMBAT, UI_MODES.NARRATIVE])('shows in the map region on the viewer turn (%s)', (phase) => {
    tablePhaseSignal.value = phase;
    render(h(App, { ui: makeUi(0) }), host);
    const banner = host.querySelector('.almanac-map [data-your-turn-banner]');
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('Round 3: it is your turn');
  });

  it('is not shown on another combatant turn', () => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    render(h(App, { ui: makeUi(1) }), host);
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();
  });
});
