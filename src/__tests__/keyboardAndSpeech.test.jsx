/** Batch 3: what the keyboard does on the map and in dialogs, and what a screen reader hears. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { cleanup } from '@testing-library/preact';
import { setupKeyboard } from '../map/input/keyboard.js';
import * as Y from 'yjs';
import { describeToken } from '../map/token-cycle.js';
import { watchMoves } from '../ui/notify/announce-moves.js';
import { closeOpenDrawer, registerOverlayCloser } from '../ui/close-drawer.js';
import { Modal } from '../ui/Modal.jsx';
import { openModal, closeAllOpenModals } from '../ui/modal-host.js';
import { wireOfflineBanner } from '../ui/sync/offline-banner.js';
import { announceMessage, announceTurn } from '../chat/announcements.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { ACTION_TYPES } from '../utils/constants.js';

const settle = () => new Promise((r) => setTimeout(r, 0));
const region = () => document.getElementById('vtt-sr-announcements');
const mapSays = () => document.getElementById('map-live-region')?.textContent;
const press = (key, target = document.activeElement ?? document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));

beforeEach(() => { document.body.innerHTML = '<div id="vtt-sr-announcements"></div>'; });
afterEach(() => { closeAllOpenModals(); cleanup(); document.body.innerHTML = ''; });

const ORC = { id: 't1', type: 'npc', name: 'Orc', map_id: 'm1', col: 7, row: 4, disposition: 'hostile', hp_current: 8, hp_max: 11 };

describe('what a selected token is called', () => {
  const state = (isGM, canMove = true) => ({
    isGM: () => isGM, canMoveToken: () => canMove, widgetManager: { userId: '@me:m' }, settings: {},
  });

  it('gives the GM side, place, health and how to move it', () => {
    expect(describeToken(state(true), ORC)).toBe('Orc, foe, column 8, row 5, 8 of 11 HP. Arrow keys move it.');
  });

  it('keeps the health of a foe from a player, and offers no move they cannot make', () => {
    expect(describeToken(state(false, false), ORC)).toBe('Orc, foe, column 8, row 5.');
  });
});

describe('the distance to a token', () => {
  const HERO = { id: 'h', name: 'Mara', owner_user_id: '@me:m', map_id: 'm1', col: 4, row: 4 };
  const state = (tokens, grid_type) => ({
    isGM: () => false, canMoveToken: () => false, widgetManager: { userId: '@me:m' }, settings: { grid_type },
    map: { id: 'm1', cell_px: 40 }, tokens: new Map(tokens.map((t) => [t.id, t])),
  });

  it('is counted in cells from the own token', () => {
    expect(describeToken(state([HERO, ORC]), ORC)).toBe('Orc, foe, column 8, row 5, 3 cells from you.');
    expect(describeToken(state([HERO, ORC], 'hex_pointy'), ORC)).toContain('3 cells from you');
    expect(describeToken(state([HERO, ORC]), { ...ORC, col: 5 })).toContain('1 cell from you');
  });

  it('is left out for the own token, and without one on that map', () => {
    expect(describeToken(state([HERO, ORC]), HERO)).not.toContain('from you');
    expect(describeToken(state([{ ...HERO, map_id: 'm2' }, ORC]), ORC)).not.toContain('from you');
  });
});

describe('moves by other people', () => {
  let doc, tokensMap, ui, dispose;
  const from = (origin, changes) => doc.transact(() => {
    for (const [id, change] of Object.entries(changes)) tokensMap.set(id, { ...tokensMap.get(id), ...change });
  }, origin);

  beforeEach(() => {
    vi.useFakeTimers();
    doc = new Y.Doc();
    tokensMap = doc.getMap('tokens');
    tokensMap.set('t1', { ...ORC });
    tokensMap.set('t2', { ...ORC, id: 't2', name: 'Wolf', col: 0 });
    ui = { state: {
      yjs: { tokensMap }, tokens: tokensMap, map: { id: 'm1', cell_px: 40 }, settings: {}, loaded: true, refreshing: false,
      isGM: () => false, widgetManager: { userId: '@me:m' }, isTokenVisibleToPlayer: (t) => t.visible !== false,
    } };
    dispose = watchMoves(ui);
  });
  afterEach(() => { dispose(); vi.useRealTimers(); });

  it('are read out once the token rests', () => {
    from('remote', { t1: { col: 6 } });
    vi.advanceTimersByTime(600);
    from('remote', { t1: { col: 5 } });
    vi.advanceTimersByTime(600);
    expect(mapSays()).toBeUndefined();
    vi.advanceTimersByTime(500);
    expect(mapSays()).toBe('Orc moves to column 6, row 5.');
  });

  it('several at once are one line', () => {
    from('remote', { t1: { col: 6 }, t2: { col: 1 } });
    vi.advanceTimersByTime(1000);
    expect(mapSays()).toBe('Orc moves to column 7, row 5. Wolf moves to column 2, row 5.');
  });

  it.each([
    ['an own move', null, { col: 6 }],
    ['a change that is not a move', 'remote', { hp_current: 1 }],
    ['a hidden token', 'remote', { col: 6, visible: false }],
    ['a token on another map', 'remote', { col: 6, map_id: 'm2' }],
  ])('say nothing for %s', (_name, origin, change) => {
    from(origin, { t1: change });
    vi.advanceTimersByTime(2000);
    expect(mapSays()).toBeUndefined();
  });

  it('say nothing while the room still loads', () => {
    ui.state.loaded = false;
    from('remote', { t1: { col: 6 } });
    vi.advanceTimersByTime(2000);
    expect(mapSays()).toBeUndefined();
  });
});

describe('keys on the map', () => {
  let mr, map, dispose;
  beforeEach(() => {
    map = Object.assign(document.createElement('div'), { tabIndex: 0 });
    document.body.append(map);
    const tokens = new Map([['t1', { ...ORC }]]);
    mr = {
      selectedToken: 't1', render: vi.fn(), stage: { container: () => map },
      state: {
        map: { width_cells: 9, height_cells: 9 }, tokens, canMoveToken: () => true,
        updateTokenPosition: vi.fn(async (id, col, row) => { tokens.set(id, { ...tokens.get(id), col, row }); }),
      },
    };
    dispose = setupKeyboard(mr);
    map.focus();
  });
  afterEach(() => dispose());

  it('a move says the new place, and the first one says how to end it', async () => {
    press('ArrowRight');
    await settle();
    expect(mapSays()).toBe('Orc, column 9, row 5. Enter keeps it here, Escape takes it back.');
    press('ArrowUp');
    await settle();
    expect(mapSays()).toBe('Column 9, row 4.');
  });

  it('says so when the token stays where it is', async () => {
    mr.state.tokens.set('t1', { ...ORC, col: 8 });
    press('ArrowRight');
    await settle();
    expect(mapSays()).toBe('Orc cannot move that way.');
  });

  it('leaves Enter to a button outside the map after a move', async () => {
    press('ArrowRight');
    await settle();
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    expect(press('Enter')).toBe(true);
    map.focus();
    expect(press('Enter')).toBe(false);
  });
});

describe('Escape', () => {
  it('closes what was opened last', () => {
    const closed = [];
    const off = ['shelf', 'fog'].map((name) => registerOverlayCloser(() => { closed.push(name); return true; }));
    closeOpenDrawer();
    off.forEach((fn) => fn());
    expect(closed).toEqual(['fog']);
  });

  it('in a dialog reaches nothing behind it, and closes only the top dialog', async () => {
    const behind = vi.fn();
    window.addEventListener('keydown', behind);
    const open = (id) => openModal((close) => h(Modal, { id, title: id, onClose: close }, h('input', null)));
    open('first');
    open('second');
    await vi.waitFor(() => expect(document.querySelector('#second').contains(document.activeElement)).toBe(true));
    press('Escape');
    expect(document.querySelector('#second')).toBeNull();
    expect(document.querySelector('#first')).not.toBeNull();
    expect(behind).not.toHaveBeenCalled();
    window.removeEventListener('keydown', behind);
  });
});

describe('one voice for each event', () => {
  const chat = () => /** @type {any} */ ({
    announcements: { combat: true, damage: true }, _send: vi.fn(async () => true), state: { settings: {}, tokens: new Map() },
  });
  const ui = () => /** @type {any} */ ({
    widgetManager: { userId: '@me:m' }, _findTokenForSender: () => null, _log: vi.fn(),
    state: { isGM: () => true, tokens: new Map(), powerLevels: { users: { '@gm:m': 100 } } },
  });

  it('sending a turn or a message says nothing, as its echo does', async () => {
    await announceTurn(chat(), 2, 'Orc', 't1');
    await announceMessage(chat(), 'Orc rolled 12.');
    expect(region().textContent).toBe('');
  });

  it('the echo of a turn is silent, and other lines are read without their stars', () => {
    logInboundChat(ui(), { sender: '@gm:m', body: "**Round 2.** Orc's turn.", vttAction: { type: ACTION_TYPES.TURN, round: 2 } });
    expect(region().textContent).toBe('');
    logInboundChat(ui(), { sender: '@gm:m', body: '**Orc** takes 5 damage.' });
    expect(region().textContent).toMatch(/: Orc takes 5 damage\.$/);
  });

  it('says when the connection is back, once', async () => {
    const dispose = wireOfflineBanner();
    window.dispatchEvent(new Event('online'));
    await new Promise((r) => requestAnimationFrame(r));
    expect(region().textContent).toBe('');
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(region().textContent).toBe('Back online.'));
    dispose();
  });
});
