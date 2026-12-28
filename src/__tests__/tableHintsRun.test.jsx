/** When the Table look shows a first-use hint, and when it stays quiet. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { signal } from '@preact/signals';

const slot = signal(/** @type {string | null} */ (null));
vi.mock('../ui/use-arrival-slot.js', () => ({ useArrivalSlot: () => ({ active: slot.value, status: 'present' }) }));

const { TableHints } = await import('../ui/table/guide/TableHints.jsx');
const { TABLE_HINT, tableHintSteps } = await import('../ui/table/guide/table-hints.js');
const { startTour, endTour } = await import('../ui/tour/tour-state.js');
const { initiativeSignal } = await import('../state/signals.js');
const { hintSeen } = await import('../ui/tool-hints.js');

const ME = '@me:m';
const MARA = { id: 'c-1', type: 'pc', name: 'Mara', player_user_id: ME };
const WOLF = { id: 'n-1', type: 'npc', name: 'Wolf' };

function makeUi({ isGM = false, tokenMap = 'm-1', npc = /** @type {any} */ (null) } = {}) {
  return /** @type {any} */ ({
    widgetManager: { userId: ME, roomId: '!r:m' },
    state: {
      isGM: () => isGM, map: { id: 'm-1' }, widgetManager: { userId: ME }, initiative: {}, settings: {},
      tokens: new Map([['t-1', { id: 't-1', sheet_id: 'c-1', map_id: tokenMap, owner_user_id: ME }]]),
      characters: new Map([['c-1', MARA]]), npcs: new Map(npc ? [[npc.id, npc]] : []),
      selectedToken: null, selectedNPCId: npc?.id ?? null, getCurrentCharacter: () => null, canEditEntity: () => true,
    },
  });
}

function addAnchors(...ids) {
  for (const id of ids) {
    const el = document.createElement('button');
    el.setAttribute('data-tour', id);
    el.getBoundingClientRect = () => /** @type {any} */ ({ left: 20, top: 20, width: 100, height: 40, right: 120, bottom: 60 });
    document.body.appendChild(el);
  }
}

const mount = (options, props = {}) => render(h(TableHints, { ui: makeUi(options), arrival: {}, phone: false, hasMap: true, fogOpen: false, ...props }));
const title = () => document.querySelector('.tour-popover__title')?.textContent ?? null;
const first = (id) => tableHintSteps(id)[0].title;
const fight = () => { initiativeSignal.value = /** @type {any} */ ({ active: true, order: [{ token_id: 't-1' }], current_index: 0 }); };

beforeEach(() => {
  localStorage.clear();
  slot.value = null;
  endTour();
  initiativeSignal.value = /** @type {any} */ ({ active: false, order: [] });
  document.body.innerHTML = '';
  addAnchors('middle', 'map-tools', 'map-tab', 'lower', 'initiative', 'turn-marker', 'cards', 'creature');
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('TableHints', () => {
  it('shows a player the map hint once', () => {
    mount();
    expect(title()).toBe(first(TABLE_HINT.MAP));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(title()).toBeNull();
    cleanup();
    mount();
    expect(title()).toBeNull();
  });

  it('stays quiet while the token of a player is on another map', () => {
    mount({ tokenMap: 'm-2' });
    expect(title()).toBeNull();
  });

  it('shows the fight hint when a fight starts, before the map hint', () => {
    slot.value = 'tour';
    mount();
    act(() => { fight(); slot.value = null; });
    expect(title()).toBe(first(TABLE_HINT.FIGHT));
  });

  it('stays quiet during the tour, which also covers the map hint', () => {
    startTour();
    mount();
    expect(title()).toBeNull();
    act(() => { endTour(); });
    expect(title()).toBeNull();
    expect(hintSeen(ME, TABLE_HINT.MAP)).toBe(true);
  });

  it('makes way for the guide', () => {
    const ui = makeUi();
    const props = { ui, arrival: {}, phone: false, hasMap: true, fogOpen: false };
    const { rerender } = render(h(TableHints, props));
    expect(title()).not.toBeNull();
    rerender(h(TableHints, { ...props, quiet: true }));
    expect(title()).toBeNull();
  });

  it('leaves the map hint for later when the tour ran without a map', () => {
    startTour();
    mount({}, { hasMap: false });
    expect(hintSeen(ME, TABLE_HINT.MAP)).toBe(false);
  });
});

it('a hint waits while the bar of a token is in use', () => {
  const bar = document.createElement('div');
  bar.className = 'token-action-bar';
  document.body.appendChild(bar);
  const view = mount();
  expect(title()).toBeNull();
  bar.remove();
  view.rerender(h(TableHints, { ui: makeUi({}), arrival: {}, phone: false, hasMap: true, fogOpen: false }));
  expect(title()).toBe(first(TABLE_HINT.MAP));
});
