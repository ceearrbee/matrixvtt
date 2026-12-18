/**
 * First-paint control budget.
 *
 * The shell's own critique scored "everyone sees everything: ~40
 * controls at first paint" as the top density problem, and PRODUCT.md
 * principle 5 makes density mode-gated. This gate counts the
 * interactive controls a freshly-entered room renders and fails when
 * that grows, in the style of the inline-style and emoji ratchets.
 *
 * Counting rules, so the number means something:
 *  - buttons, links, form fields and ARIA widget roles count;
 *  - screen-reader-only and aria-hidden nodes do not, since nobody
 *    sees them;
 *  - anything inside a closed <details> does not - that is the whole
 *    point of a disclosure - but its summary does;
 *  - phone-only chrome (the bottom tab bar, the drawer toggles) does
 *    not count against the desktop budget, and vice versa.
 *
 * Lower these ceilings as later phases land. Never raise one without
 * saying why in the commit message.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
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

const { mountApp } = await import('../ui/App.jsx');
const {
  tablePhaseSignal, activeToolGroupSignal, layoutModeSignal,
  mobilePaneSignal, mobilePaneChosenSignal, phoneDockExpandedSignal,
} = await import('../state/ui-signals.js');
const { UI_MODES, TOOL_GROUPS, LAYOUT_MODES } = await import('../utils/constants.js');
const { loadTestMap } = await import('./helpers/loadedMap.js');
const { activeMapIdSignal } = await import('../state/signals.js');

// A GM and a player: the two first-paint states the budget is about. Both land on a blank campaign, the worst case -
// which is also the case with no map, so the drawing toolbar and the
// zoom controls are not on screen to be counted.
// Sidebar collapse buttons add 1 control each to left rail and desktop companion bar.
// One arrival surface shows at a time (arrival-queue.js), so a first visit
// is measured twice: with the privacy notice up, and after it is answered,
// when Next steps takes the slot. The tour offer waits behind both.
const NOTICE_SEEN = 'vtt:readable-notice-seen:!r:m::@me:m';
// The map toolbar (group tabs, collapse toggle and the Nav group) once a map
// is loaded. Undo, Redo and zoom sit behind the More button, so a GM has
// 3 tabs + toggle + Select, Measure, Ping, Player view, More.
const TOOLBAR_CEILING = { gm: 9, player: 7 };
const STATES = {
  'with the privacy notice up': { seen: false, ceiling: { gm: 25, player: 23 } },
  'after the notice is answered': { seen: true, ceiling: { gm: 29, player: 24 } },
};

function makeUi(isGM) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      tokens: new Map(), maps: new Map(), characters: new Map(), npcs: new Map(),
      items: new Map(), spells: new Map(), handouts: new Map(), tables: new Map(),
      pages: new Map(), pins: new Map(), walls: new Map(), lights: new Map(),
      templates: new Map(), drawings: [], roomMembers: [{ userId: '@me:m' }],
      settings: { name: 'r', systemConfig: {}, gm_user_ids: isGM ? ['@me:m'] : [] },
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      fog: { mode: null, revealed: [] },
      activeMapId: null, powerLevels: null, damageLog: [], pendingKnocks: [],
      getCurrentCharacter: () => null,
      isTokenVisibleToPlayer: () => true,
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m', canLeave: true, isAppClient: true },
    _isMyCombatTurn: () => false,
    _currentTab: 'sheet',
    chat: { announcements: {} },
    _latestDiceResult: '',
  });
}

const CONTROLS = 'button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="radio"]';
const PHONE_ONLY = '.mobile-tab-bar, .shell__mobile-toggle';

function countControls(host) {
  return [...host.querySelectorAll(CONTROLS)].filter((el) => {
    if (el.closest('.sr-only, [hidden], [aria-hidden="true"]')) return false;
    if (el.closest(PHONE_ONLY) || el.matches(PHONE_ONLY)) return false;
    const details = el.closest('details');
    if (details && !details.open && !el.closest('summary')) return false;
    return true;
  });
}

describe('first-paint control budget', () => {
  let host;
  beforeEach(() => {
    localStorage.clear();
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    layoutModeSignal.value = LAYOUT_MODES.TEXT;
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    host.remove();
    activeMapIdSignal.value = null;
  });

  for (const [state, { seen, ceiling }] of Object.entries(STATES)) {
    for (const [role, isGM] of [['gm', true], ['player', false]]) {
      it(`a ${role} sees at most ${ceiling[role]} controls ${state}`, () => {
        if (seen) localStorage.setItem(NOTICE_SEEN, '1');
        mountApp(host, makeUi(isGM));
        const controls = countControls(host);
        const names = controls.map((el) => el.getAttribute('aria-label') || el.textContent?.trim() || el.tagName);
        expect(controls.length, `over budget:\n${names.join('\n')}`).toBeLessThanOrEqual(ceiling[role]);
      });
    }
  }

  it('stacks at most one arrival surface above the map', () => {
    for (const [, { seen }] of Object.entries(STATES)) {
      for (const isGM of [true, false]) {
        localStorage.clear();
        if (seen) localStorage.setItem(NOTICE_SEEN, '1');
        const scratch = document.createElement('div');
        document.body.appendChild(scratch);
        mountApp(scratch, makeUi(isGM));
        expect(scratch.querySelectorAll('.room-notice, .next-steps, .tour-offer').length).toBe(1);
        scratch.remove();
      }
    }
  });

  for (const [role, isGM] of [['gm', true], ['player', false]]) {
    it(`a ${role} sees at most ${TOOLBAR_CEILING[role]} toolbar controls once a map is loaded`, () => {
      const ui = makeUi(isGM);
      ui.state.map = loadTestMap();
      mountApp(host, ui);
      const toolbar = host.querySelector('.draw-toolbar');
      expect(toolbar).not.toBeNull();
      const controls = countControls(toolbar);
      const names = controls.map((el) => el.getAttribute('aria-label') || el.textContent?.trim() || el.tagName);
      expect(controls.length, `over budget:\n${names.join('\n')}`).toBeLessThanOrEqual(TOOLBAR_CEILING[role]);
    });
  }

  function countFresh(isGM) {
    const scratch = document.createElement('div');
    document.body.appendChild(scratch);
    mountApp(scratch, makeUi(isGM));
    const n = countControls(scratch).length;
    scratch.remove();
    return n;
  }

  it('a player never sees more than a GM', () => {
    expect(countFresh(false)).toBeLessThanOrEqual(countFresh(true));
  });

  // Counting controls missed the first shape of the next-steps panel:
  // five controls, but a hint sentence and a button row each, ~a quarter
  // of the shell height sat on the map. Persistent chrome is measured by
  // the rows it costs as well as the controls it carries.
  it('spends at most one row of the shell on the first-run surface', () => {
    localStorage.setItem(NOTICE_SEEN, '1');
    mountApp(host, makeUi(true));
    const firstRun = host.querySelector('.next-steps');
    expect(firstRun).not.toBeNull();
    for (const blockTag of ['p', 'ul', 'ol', 'li', 'section', 'div']) {
      expect(firstRun.querySelector(blockTag), `${blockTag} inside the first-run surface`).toBeNull();
    }
  });

  // The repo-wide emoji scan works off a list of known chrome emoji, so
  // an emoji nobody thought to list rides along - "🧙 Wizard" sat on the
  // empty roster for months. First paint is small enough to check
  // exhaustively instead: whatever is on screen when someone arrives is
  // chrome, and chrome is words and line icons.
  it('names every first-paint control without an emoji', () => {
    mountApp(host, makeUi(true));
    const offenders = countControls(host)
      .map((el) => el.textContent?.trim() ?? '')
      .filter((text) => /\p{Extended_Pictographic}/u.test(text));
    expect(offenders).toEqual([]);
  });
});

// A GM on a phone lands on the map under the same bottom dock as a player.
// The dock reuses the log and composer already in the shell, so the only
// control it may add is its handle.
describe('GM phone first paint', () => {
  beforeEach(() => {
    localStorage.clear();
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    layoutModeSignal.value = LAYOUT_MODES.TEXT;
    mobilePaneSignal.value = 'chat';
    mobilePaneChosenSignal.value = false;
    phoneDockExpandedSignal.value = false;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    activeMapIdSignal.value = null;
  });

  function countWithMap(isGM, phone) {
    vi.stubGlobal('matchMedia', () => ({
      matches: phone, addEventListener() {}, removeEventListener() {},
    }));
    mobilePaneSignal.value = 'chat';
    mobilePaneChosenSignal.value = false;
    const scratch = document.createElement('div');
    document.body.appendChild(scratch);
    const ui = makeUi(isGM);
    ui.state.map = loadTestMap();
    mountApp(scratch, ui);
    const n = countControls(scratch).length;
    const dock = scratch.querySelector('[data-phone-dock-handle]') !== null;
    scratch.remove();
    return { n, dock };
  }

  it('adds at most the dock handle to what the same GM sees on desktop', () => {
    const desktop = countWithMap(true, false);
    const phone = countWithMap(true, true);
    expect(desktop.dock).toBe(false);
    expect(phone.dock).toBe(true);
    expect(phone.n).toBeLessThanOrEqual(desktop.n + 1);
  });

  it('never shows a player on a phone more than a GM', () => {
    expect(countWithMap(false, true).n).toBeLessThanOrEqual(countWithMap(true, true).n);
  });
});
