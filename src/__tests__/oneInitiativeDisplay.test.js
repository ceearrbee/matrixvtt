/**
 * CombatInitiativeStrip is the single map-edge turn-order ribbon for
 * active combat across all phases; InitiativeBar delegates active
 * combat to CombatInitiativeStrip rather than rendering a second
 * `.initiative-panel` view.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h, render as renderInto } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import './helpers/classic-look.js';

vi.mock('@dnd-kit/core', async (importOriginal) => ({
  ...(await importOriginal()),
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(), useSensors: vi.fn(() => []),
  PointerSensor: {}, KeyboardSensor: {},
}));
vi.mock('@dnd-kit/sortable', async (importOriginal) => ({
  ...(await importOriginal()),
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
}));

const { InitiativeBar } = await import('../ui/InitiativeBar.jsx');
const { initiativeSignal, tokensSignal } = await import('../state/signals.js');
const { mountApp } = await import('../ui/App.jsx');
const { tablePhaseSignal } = await import('../state/ui-signals.js');
const { UI_MODES } = await import('../utils/constants.js');

const order = [{ token_id: 't1', name: 'Aria', initiative: 18, hp_current: 9, hp_max: 12 }];

function makeUi() {
  return /** @type {any} */ ({
    state: {
      isGM: () => true,
      initiative: { active: true, round: 1, current_index: 0, order },
      tokens: new Map([['t1', { id: 't1', name: 'Aria', color: '#888' }]]),
      settings: { systemConfig: {} },
      fog: { mode: null, revealed: [] },
      isTokenVisibleToPlayer: () => true,
    },
    widgetManager: { userId: '@me:m' },
    _isMyCombatTurn: () => false,
  });
}

function makeAppUi() {
  const ui = makeUi();
  return /** @type {any} */ ({
    ...ui,
    state: {
      ...ui.state,
      maps: new Map(), characters: new Map(), npcs: new Map(), items: new Map(), spells: new Map(),
      handouts: new Map(), tables: new Map(), pages: new Map(), pins: new Map(), walls: new Map(),
      lights: new Map(), templates: new Map(), drawings: [], roomMembers: [{ userId: '@me:m' }],
      settings: { name: 'r', systemConfig: {}, gm_user_ids: ['@me:m'] },
      activeMapId: null, powerLevels: null, damageLog: [], pendingKnocks: [],
      getCurrentCharacter: () => null,
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m', canLeave: true, isAppClient: true },
    _currentTab: 'sheet',
    chat: { announcements: {} },
    _latestDiceResult: '',
  });
}

describe('one initiative display', () => {
  beforeEach(() => {
    initiativeSignal.value = { active: true, round: 1, current_index: 0, order };
    tokensSignal.value = new Map([['t1', { id: 't1', name: 'Aria', color: '#888' }]]);
  });
  afterEach(() => {
    cleanup();
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
  });

  it.each([
    [UI_MODES.COMBAT, 1, 0],
    [UI_MODES.NARRATIVE, 1, 0],
  ])('App in %s shows %i CombatInitiativeStrip and %i legacy tracker', (phase, strips, panels) => {
    tablePhaseSignal.value = phase;
    const host = document.createElement('div');
    document.body.appendChild(host);
    mountApp(host, makeAppUi());
    expect(host.querySelectorAll('.combat-init-strip')).toHaveLength(strips);
    expect(host.querySelectorAll('.initiative-panel')).toHaveLength(panels);
    renderInto(null, host);
    host.remove();
  });

  it('renders CombatInitiativeStrip by default when combat is active', () => {
    const { container } = render(h(InitiativeBar, { ui: makeUi() }));
    expect(container.querySelector('.combat-init-strip')).not.toBeNull();
    expect(container.querySelector('.initiative-panel')).toBeNull();
  });

  it('names the active combatant on the strip', () => {
    const { container } = render(h(InitiativeBar, { ui: makeUi() }));
    expect(container.textContent).toContain('Aria');
  });
});
