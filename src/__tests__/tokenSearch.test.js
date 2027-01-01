/** Search lists a token, map, roll table or pin only to those who can see it. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { act } from 'preact/test-utils';
import { showCommandPalette } from '../ui/command-palette.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';
import { VTT_EVENTS } from '../utils/constants.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { isTokenVisibleToPlayer } from '../state/reader.js';
import { FOG_MODES } from '../utils/ui-constants.js';
import { fogSignal } from '../state/signals.js';

const GM = '@gm:m';
const MARA = '@mara:m';
const token = (id, name, map_id, col, owner_user_id) => [id, { id, name, map_id, col, row: 0, owner_user_id }];
const TOKENS = [
  token('t-fog', 'Lurking ogre', 'cave', 5, GM),
  token('t-seen', 'Friendly smith', 'cave', 1, GM),
  token('t-mara', 'Mara', 'cave', 6, MARA),
  // Cell 1,0 is revealed on the cave map, which says nothing about the keep.
  token('t-keep', 'Sleeping dragon', 'keep', 1, GM),
  token('t-horse', 'Horse of Mara', 'keep', 2, MARA),
];
const ALL = TOKENS.map(([, t]) => t.name);

function makeUi(me, mode = FOG_MODES.HIDDEN) {
  const state = /** @type {any} */ ({
    tokens: new Map(TOKENS), activeMapId: 'cave', fog: { mode, revealed: ['1,0'] },
    isGM: () => me === GM, widgetManager: { userId: me }, powerLevels: { users: { [GM]: 100 } },
  });
  fogSignal.value = new Map([['cave', state.fog]]);
  state.isTokenVisibleToPlayer = (t, set) => isTokenVisibleToPlayer(state, t, set);
  return /** @type {any} */ ({ state });
}

function found(ui, names = ALL) {
  showCommandPalette(ui);
  return names.filter((name) => {
    fireEvent.input(document.getElementById('cp-input'), { target: { value: name } });
    return [...document.querySelectorAll('.cp-row__name')].some((row) => row.textContent === name);
  });
}

afterEach(() => { closeAllOpenModals(); fogSignal.value = new Map(); });

describe('tokens in search', () => {
  it('lists every token for the GM', () => {
    expect(found(makeUi(GM))).toEqual(ALL);
  });

  it('leaves out tokens in fog and on other maps for a player, but keeps their own', () => {
    expect(found(makeUi(MARA))).toEqual(['Friendly smith', 'Mara', 'Horse of Mara']);
  });

  it('lists the whole active map for a player when fog is off', () => {
    expect(found(makeUi(MARA, 'visible'))).toEqual(['Lurking ogre', 'Friendly smith', 'Mara', 'Horse of Mara']);
  });
});

const pin = (id, label, map_id, col, extra = {}) => [id, { id, label, map_id, col, row: 0, ...extra }];
const PINS = [
  pin('p-well', 'Old well', 'cave', 1),
  pin('p-door', 'Secret door', 'cave', 1, { gm_only: true }),
  pin('p-vault', 'Buried vault', 'cave', 5),
  pin('p-throne', 'Throne', 'keep', 1),
];
const WORLD = ['Cave', 'Keep', 'Wandering monsters', ...PINS.map(([, p]) => p.label)];

function makeWorldUi(me, { switchMap = vi.fn(), previewMap = vi.fn(), mode } = {}) {
  const ui = makeUi(me, mode);
  Object.assign(ui.state, {
    maps: new Map([['cave', { id: 'cave', name: 'Cave' }], ['keep', { id: 'keep', name: 'Keep' }]]),
    tables: new Map([['rt', { id: 'rt', name: 'Wandering monsters' }]]),
    pins: new Map(PINS),
    map: { cell_px: 40 },
    switchMap,
    previewMap,
  });
  ui.mapRenderer = { state: ui.state, panTo: vi.fn(), panToToken: vi.fn() };
  return ui;
}

function pick(name) {
  const input = document.getElementById('cp-input');
  act(() => fireEvent.input(input, { target: { value: name } }));
  act(() => fireEvent.keyDown(input, { key: 'Enter' }));
}

describe('maps, roll tables and pins in search', () => {
  it('lists all of them for the GM, on every map', () => {
    expect(found(makeWorldUi(GM), WORLD)).toEqual(WORLD);
  });

  it('gives a player no maps or roll tables, and only the pins they could see on the open map', () => {
    expect(found(makeWorldUi(MARA), WORLD)).toEqual(['Old well']);
  });

  it('lists every pin on the open map for a player when fog is off, but not GM-only ones', () => {
    expect(found(makeWorldUi(MARA, { mode: FOG_MODES.VISIBLE }), WORLD)).toEqual(['Old well', 'Buried vault']);
  });

  it('pans to a pin on the open map and not to one on another map', () => {
    const ui = makeWorldUi(GM);
    showCommandPalette(ui);
    pick('Old well');
    expect(ui.mapRenderer.panTo).toHaveBeenCalledWith(60, 20);
    closeAllOpenModals();
    ui.mapRenderer.panTo.mockClear();
    showCommandPalette(ui);
    pick('Throne');
    expect(ui.mapRenderer.panTo).not.toHaveBeenCalled();
  });

  it('looks at a picked map for the GM alone and never puts it down for everyone', () => {
    const ui = makeWorldUi(GM);
    showCommandPalette(ui);
    pick('Keep');
    expect(ui.state.previewMap).toHaveBeenCalledWith('keep');
    expect(ui.state.switchMap).not.toHaveBeenCalled();
  });

  it('shows the error when a pick fails after it started', async () => {
    expectConsoleError(/CommandPalette/);
    const failure = new VTTError(ErrorType.PERMISSION, 'Only the GM can switch maps.');
    const ui = makeWorldUi(GM, { previewMap: vi.fn(() => { throw failure; }) });
    const seen = [];
    const messages = [];
    const onError = (e) => { seen.push(e.detail.error); messages.push(e.detail.message); };
    window.addEventListener(VTT_EVENTS.ERROR, onError);
    showCommandPalette(ui);
    pick('Keep');
    await new Promise((r) => setTimeout(r, 0));
    window.removeEventListener(VTT_EVENTS.ERROR, onError);
    expect(seen).toEqual([failure]);
    expect(messages[0]).toMatch(/Only the GM can switch maps/);
  });
});

describe('creature sheets in search', () => {
  const npcs = new Map([
    ['n-boss', { id: 'n-boss', name: 'Orc War Boss' }],
    ['n-wolf', { id: 'n-wolf', name: 'Pet wolf', controlled_by: MARA }],
  ]);
  const withNpcs = (me) => {
    const ui = makeUi(me);
    ui.state.npcs = npcs;
    return ui;
  };

  it('lists every creature for the GM', () => {
    expect(found(withNpcs(GM), ['Orc War Boss', 'Pet wolf'])).toEqual(['Orc War Boss', 'Pet wolf']);
  });

  it('lists only the creatures a player controls', () => {
    expect(found(withNpcs(MARA), ['Orc War Boss', 'Pet wolf'])).toEqual(['Pet wolf']);
  });
});

describe('items in search', () => {
  const items = new Map([
    ['i-held', { id: 'i-held', name: 'Held rope' }],
    ['i-loose', { id: 'i-loose', name: 'Loose crown' }],
    ['i-map', { id: 'i-map', name: 'Mapped chest' }],
  ]);
  const withItems = (me) => {
    const ui = makeUi(me);
    Object.assign(ui.state, {
      items,
      characters: new Map([['c1', { id: 'c1', name: 'Mara', inventory_ids: ['i-held'] }]]),
    });
    ui.state.tokens.set('t-chest', { id: 't-chest', name: 'Chest', type: 'item', item_id: 'i-map', map_id: 'cave' });
    return ui;
  };
  const NAMES = ['Held rope', 'Loose crown', 'Mapped chest'];

  it('lists every item for the GM', () => {
    expect(found(withItems(GM), NAMES)).toEqual(NAMES);
  });

  it('lists for a player only the items a character carries', () => {
    expect(found(withItems(MARA), NAMES)).toEqual(['Held rope']);
  });
});

describe('a token on another map', () => {
  const elsewhere = (me) => {
    const ui = makeWorldUi(me);
    ui.state.tokens.set('t-keep', { id: 't-keep', name: 'Sleeping dragon', map_id: 'keep', col: 1, row: 0 });
    ui.state.tokens.set('t-horse', { id: 't-horse', name: 'Horse of Mara', map_id: 'keep', col: 2, row: 0, owner_user_id: MARA });
    ui.previewToken = vi.fn();
    return ui;
  };

  it('is looked at by the GM before the map pans to it', () => {
    const ui = elsewhere(GM);
    const order = [];
    ui.state.previewMap = vi.fn(() => order.push('look'));
    ui.mapRenderer.panToToken = vi.fn(() => order.push('pan'));
    showCommandPalette(ui);
    pick('Sleeping dragon');
    expect(ui.state.previewMap).toHaveBeenCalledWith('keep');
    expect(order).toEqual(['look', 'pan']);
  });

  it('is not looked at or panned to when a player picks their own token there', () => {
    const ui = elsewhere(MARA);
    showCommandPalette(ui);
    pick('Horse of Mara');
    expect(ui.state.previewMap).not.toHaveBeenCalled();
    expect(ui.mapRenderer.panToToken).not.toHaveBeenCalled();
    expect(ui.previewToken).toHaveBeenCalledWith('t-horse');
  });

  it('does not look at a map for a token on the open map', () => {
    const ui = elsewhere(GM);
    showCommandPalette(ui);
    pick('Friendly smith');
    expect(ui.state.previewMap).not.toHaveBeenCalled();
    expect(ui.mapRenderer.panToToken).toHaveBeenCalledWith('t-seen');
  });
});
