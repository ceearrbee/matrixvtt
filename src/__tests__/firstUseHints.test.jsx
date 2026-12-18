import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { signal } from '@preact/signals';

const slot = signal(/** @type {string | null} */ (null));
vi.mock('../ui/use-arrival-slot.js', () => ({
  useArrivalSlot: () => ({ active: slot.value, status: 'present' }),
}));

const { FirstUseHints } = await import('../ui/FirstUseHints.jsx');
const { FIRST_USE_STEPS, FIRST_USE_HINT } = await import('../ui/first-use-hints.js');
const { activeToolGroupSignal, activeMapToolSignal, oneShotMapModeSignal } =
  await import('../state/ui-signals.js');
const { initiativeSignal } = await import('../state/signals.js');
const { tourRunningSignal, startTour } = await import('../ui/tour/tour-state.js');
const { TOOL_GROUPS } = await import('../utils/constants.js');
const { FOG_BRUSH_TOOLS } = await import('../utils/ui-constants.js');
const { ARRIVAL } = await import('../ui/arrival-queue.js');

const ME = '@me:m';

function makeUi({ isGM = true, userId = ME } = {}) {
  return /** @type {any} */ ({
    state: { isGM: () => isGM, initiative: { active: false } },
    widgetManager: { userId, roomId: '!r:m' },
  });
}

function addAnchor(id) {
  const el = document.createElement('button');
  el.setAttribute('data-tour', id);
  el.getBoundingClientRect = () => /** @type {any} */ ({
    left: 20, top: 20, width: 100, height: 40, right: 120, bottom: 60,
  });
  document.body.appendChild(el);
  return el;
}

function addAnchorsFor(hint) {
  FIRST_USE_STEPS[hint].forEach((s) => addAnchor(s.anchor));
}

const popover = () => document.querySelector('.tour-popover');
const button = (label) => [...popover().querySelectorAll('button')].find((b) => b.textContent === label);
const seenKey = (hint, user = ME) => `vtt:tool-hint-seen:${hint}::${user}`;

beforeEach(() => {
  localStorage.clear();
  slot.value = null;
  activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  activeMapToolSignal.value = 'pointer';
  oneShotMapModeSignal.value = null;
  tourRunningSignal.value = false;
  document.body.innerHTML = '';
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('FirstUseHints, Map setup', () => {
  it('stays quiet until the GM opens the Map setup tab', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    render(h(FirstUseHints, { ui: makeUi() }));
    expect(popover()).toBeNull();
    act(() => { activeToolGroupSignal.value = TOOL_GROUPS.GM; });
    expect(popover()).not.toBeNull();
    expect(popover().querySelector('.tour-popover__count').textContent).toBe(`1 of ${FIRST_USE_STEPS[FIRST_USE_HINT.MAP_SETUP].length}`);
  });

  it('walks the steps with Next and ends on Got it', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    render(h(FirstUseHints, { ui: makeUi() }));
    const count = FIRST_USE_STEPS[FIRST_USE_HINT.MAP_SETUP].length;
    for (let i = 1; i < count; i += 1) fireEvent.click(button('Next'));
    expect(button('Next')).toBeUndefined();
    fireEvent.click(button('Got it'));
    expect(popover()).toBeNull();
  });

  it('Escape closes it', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    render(h(FirstUseHints, { ui: makeUi() }));
    fireEvent.keyDown(popover(), { key: 'Escape' });
    expect(popover()).toBeNull();
  });

  it('shows once per user and never again after it ends', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    const first = render(h(FirstUseHints, { ui: makeUi() }));
    expect(localStorage.getItem(seenKey(FIRST_USE_HINT.MAP_SETUP))).toBe('1');
    fireEvent.keyDown(popover(), { key: 'Escape' });
    first.unmount();
    render(h(FirstUseHints, { ui: makeUi() }));
    expect(popover()).toBeNull();
  });

  it('scopes the seen flag to the user', () => {
    localStorage.setItem(seenKey(FIRST_USE_HINT.MAP_SETUP), '1');
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    render(h(FirstUseHints, { ui: makeUi({ userId: '@other:m' }) }));
    expect(popover()).not.toBeNull();
  });

  it('is for the GM only', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    render(h(FirstUseHints, { ui: makeUi({ isGM: false }) }));
    expect(popover()).toBeNull();
  });

  it('waits when no anchor is on screen, and does not use up the hint', () => {
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    render(h(FirstUseHints, { ui: makeUi() }));
    expect(popover()).toBeNull();
    expect(localStorage.getItem(seenKey(FIRST_USE_HINT.MAP_SETUP))).toBeNull();
  });
});

describe('FirstUseHints, fog tool', () => {
  it('shows when a fog tool is picked', () => {
    addAnchorsFor(FIRST_USE_HINT.FOG);
    render(h(FirstUseHints, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = FOG_BRUSH_TOOLS.REVEAL; });
    expect(popover()).not.toBeNull();
    expect(localStorage.getItem(seenKey(FIRST_USE_HINT.FOG))).toBe('1');
  });
});

describe('FirstUseHints, combat', () => {
  it('shows when combat is on', () => {
    addAnchorsFor(FIRST_USE_HINT.COMBAT);
    const ui = makeUi();
    ui.state.initiative.active = true;
    render(h(FirstUseHints, { ui }));
    expect(popover()).not.toBeNull();
    expect(localStorage.getItem(seenKey(FIRST_USE_HINT.COMBAT))).toBe('1');
  });

  it('reacts to the initiative signal when combat starts', () => {
    addAnchorsFor(FIRST_USE_HINT.COMBAT);
    const ui = makeUi();
    render(h(FirstUseHints, { ui }));
    expect(popover()).toBeNull();
    act(() => {
      ui.state.initiative.active = true;
      initiativeSignal.value = { active: true };
    });
    expect(popover()).not.toBeNull();
  });
});

describe('FirstUseHints, never stacks', () => {
  it.each([ARRIVAL.INVITE, ARRIVAL.PRIVACY, ARRIVAL.NEXT_STEPS, ARRIVAL.TOUR])(
    'waits while the arrival queue shows %s',
    (surface) => {
      addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
      activeToolGroupSignal.value = TOOL_GROUPS.GM;
      slot.value = surface;
      render(h(FirstUseHints, { ui: makeUi() }));
      expect(popover()).toBeNull();
      expect(localStorage.getItem(seenKey(FIRST_USE_HINT.MAP_SETUP))).toBeNull();
      act(() => { slot.value = null; });
      expect(popover()).not.toBeNull();
    },
  );

  it('waits until the reader leaves a text field, since a hint takes focus', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    const field = document.body.appendChild(document.createElement('textarea'));
    field.focus();
    render(h(FirstUseHints, { ui: makeUi() }));
    expect(popover()).toBeNull();
    act(() => { field.blur(); });
    expect(popover()).not.toBeNull();
  });

  it('waits while the guided tour runs', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    startTour();
    render(h(FirstUseHints, { ui: makeUi() }));
    expect(popover()).toBeNull();
  });

  it('shows one hint at a time and the next after the first ends', () => {
    addAnchorsFor(FIRST_USE_HINT.MAP_SETUP);
    addAnchorsFor(FIRST_USE_HINT.FOG);
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    activeMapToolSignal.value = FOG_BRUSH_TOOLS.REVEAL;
    render(h(FirstUseHints, { ui: makeUi() }));
    expect(document.querySelectorAll('.tour-popover')).toHaveLength(1);
    const first = popover().querySelector('.tour-popover__title').textContent;
    expect(first).toBe(FIRST_USE_STEPS[FIRST_USE_HINT.FOG][0].title);
    fireEvent.keyDown(popover(), { key: 'Escape' });
    expect(document.querySelectorAll('.tour-popover')).toHaveLength(1);
    expect(popover().querySelector('.tour-popover__title').textContent)
      .toBe(FIRST_USE_STEPS[FIRST_USE_HINT.MAP_SETUP][0].title);
  });
});
