/**
 * While the your-turn banner shows, it is the viewer's only End turn control
 * and only "Your turn" label. The GM never gets the banner and keeps every
 * control. A phone shows the banner only in the map pane, where no other turn
 * control exists, so nothing is hidden there.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { showsYourTurnBanner, bannerOwnsTurnControls } from '../ui/combat/your-turn.js';
import { QuickTray } from '../ui/QuickTray.jsx';
import { CombatTab } from '../ui/CombatTab.jsx';
import { CombatInitiativeStrip } from '../ui/CombatInitiativeStrip.jsx';
import { initiativeSignal, tokensSignal } from '../state/signals.js';
import dnd5e from '../content/rulesets/dnd5e.json';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  MouseSensor: {}, TouchSensor: {},
  closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  horizontalListSortingStrategy: vi.fn(),
}));

const ME = '@me:m';
const GM = '@gm:m';
const order = [
  { id: 'e1', token_id: 't1', name: 'Aria', hp_current: 9, hp_max: 12, initiative: 15 },
  { id: 'e2', token_id: 't2', name: 'Brox', hp_current: 7, hp_max: 7, initiative: 11 },
];
const combat = (current_index) => ({ active: true, round: 2, current_index, order });

function makeUi({ isGM = false, viewer = isGM ? GM : ME, current = 0, owners = { t1: ME, t2: GM } } = {}) {
  const initiative = combat(current);
  initiativeSignal.value = initiative;
  const tokens = new Map(Object.entries(owners).map(([id, owner]) => [id, { id, name: id, owner_user_id: owner }]));
  tokensSignal.value = tokens;
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      initiative,
      tokens,
      characters: new Map(),
      npcs: new Map(),
      items: new Map(),
      spells: new Map(),
      settings: { systemConfig: dnd5e },
      widgetManager: { userId: viewer },
    },
    _isMyCombatTurn: () => tokens.get(order[current].token_id)?.owner_user_id === viewer,
    nextTurn: vi.fn(),
    prevTurn: vi.fn(),
    rollDice: vi.fn(),
    reorderInitiative: vi.fn(),
    toggleCombatAction: vi.fn(),
    rollAttributeCheck: vi.fn(),
    _calcModifier: (v) => v,
  });
}

const endTurnButtons = (c) => c.querySelectorAll(
  '[data-action="end-turn"], [data-quick="next-turn"], .ie__end-turn',
);
const yourTurnLabels = (c) => [...c.querySelectorAll('.your-turn-banner')]
  .filter((el) => el.textContent === 'Your turn');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
  tokensSignal.value = new Map();
});

describe('showsYourTurnBanner', () => {
  it('is true for a player on a turn they own', () => {
    const ui = makeUi();
    expect(showsYourTurnBanner(ui.state, ui.state.initiative)).toBe(true);
  });

  it('is false for the GM, even on a token the GM owns', () => {
    const ui = makeUi({ isGM: true, owners: { t1: GM, t2: ME } });
    expect(showsYourTurnBanner(ui.state, ui.state.initiative)).toBe(false);
  });

  it('is false on another combatant turn or with combat off', () => {
    const ui = makeUi({ current: 1 });
    expect(showsYourTurnBanner(ui.state, ui.state.initiative)).toBe(false);
    expect(showsYourTurnBanner(ui.state, { ...combat(0), active: false })).toBe(false);
    expect(showsYourTurnBanner(ui.state, undefined)).toBe(false);
  });

  it('survives a state with no token map', () => {
    expect(showsYourTurnBanner({ widgetManager: { userId: ME } }, combat(0))).toBe(false);
  });
});

describe('bannerOwnsTurnControls', () => {
  it('follows the banner on a desktop viewport', () => {
    const ui = makeUi();
    expect(bannerOwnsTurnControls(ui.state, ui.state.initiative)).toBe(true);
  });

  it('is false on a phone, where the banner is in the map pane alone', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const ui = makeUi();
    expect(bannerOwnsTurnControls(ui.state, ui.state.initiative)).toBe(false);
  });
});

describe('a player on their own turn with the banner showing', () => {
  it('QuickTray has no End turn', () => {
    const { container } = render(h(QuickTray, { ui: makeUi() }));
    expect(endTurnButtons(container)).toHaveLength(0);
  });

  it('the initiative strip has no End turn and can take focus from the banner', () => {
    const { container } = render(h(CombatInitiativeStrip, { ui: makeUi() }));
    expect(container.querySelector('.combat-init-strip').getAttribute('tabindex')).toBe('-1');
    expect(endTurnButtons(container)).toHaveLength(0);
  });

  it('the combat tab has no End turn button and no Your turn label', () => {
    const { container } = render(h(CombatTab, { ui: makeUi() }));
    expect(endTurnButtons(container)).toHaveLength(0);
    expect(yourTurnLabels(container)).toHaveLength(0);
    expect(container.querySelector('.combat-current-card-wrapper').textContent).toContain('Current: Aria');
  });
});

describe('the GM keeps their own controls', () => {
  const gm = () => makeUi({ isGM: true, owners: { t1: GM, t2: ME } });

  it('the strip keeps End turn while QuickTray omits the GM duplicate', () => {
    const tray = render(h(QuickTray, { ui: gm() }));
    expect(tray.container.querySelector('[data-quick="next-turn"]')).toBeNull();
    cleanup();
    const strip = render(h(CombatInitiativeStrip, { ui: gm() }));
    expect(strip.container.querySelector('[data-action="end-turn"]')).not.toBeNull();
  });

  it('the combat tab keeps its single End turn action and the Your turn label', () => {
    const { container } = render(h(CombatTab, { ui: gm() }));
    expect(container.querySelector('.combat-tab__turn-actions [data-action="end-turn"]')).not.toBeNull();
    expect(container.querySelector('.ie__end-turn')).toBeNull();
    expect(yourTurnLabels(container).length).toBeGreaterThan(0);
  });

  it('the turn order list holds only list items', () => {
    const { container } = render(h(CombatTab, { ui: gm() }));
    const children = [...container.querySelector('.initiative-entries').children];
    expect(children.map((el) => el.getAttribute('role'))).toEqual(['listitem', 'listitem']);
  });
});

describe('a player on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  });

  it('keeps End turn and the label in the panel pane', () => {
    const { container } = render(h(CombatTab, { ui: makeUi() }));
    expect(container.querySelector('.combat-tab__turn-actions [data-action="end-turn"]')).not.toBeNull();
    expect(container.querySelector('.ie__end-turn')).not.toBeNull();
    expect(yourTurnLabels(container).length).toBeGreaterThan(0);
  });
});
