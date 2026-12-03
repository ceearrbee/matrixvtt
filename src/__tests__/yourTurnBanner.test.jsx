/**
 * The your-turn banner tells a player the table is waiting on them and
 * puts "End my turn" in reach of the map.
 *
 * Ownership is the rule canMoveToken and canWriteInitiative already
 * use: `owner_user_id` equals the viewer's user id. The banner shows
 * only when the current entry's token is owned, so the button it
 * offers is one the writer will accept.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, h } from 'preact';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'preact/test-utils';
import { isViewersTurn, ownedTokenIds } from '../ui/combat/your-turn.js';
import { YourTurnBanner } from '../ui/YourTurnBanner.jsx';
import { initiativeSignal } from '../state/signals.js';

const ME = '@me:m';
const order = [
  { id: 'e1', name: 'Aria', token_id: 't1' },
  { id: 'e2', name: 'Brox', token_id: 't2' },
];
const combat = (current_index, round = 2) => ({ active: true, round, current_index, order });

describe('isViewersTurn', () => {
  it('is true when the current entry token is owned', () => {
    expect(isViewersTurn(combat(0), new Set(['t1']))).toBe(true);
  });

  it('is false when another token holds the turn', () => {
    expect(isViewersTurn(combat(1), new Set(['t1']))).toBe(false);
  });

  it('is false when combat is not active', () => {
    expect(isViewersTurn({ ...combat(0), active: false }, new Set(['t1']))).toBe(false);
  });

  it('is false for an empty order or an index outside it', () => {
    expect(isViewersTurn({ active: true, round: 1, current_index: 0, order: [] }, new Set(['t1']))).toBe(false);
    expect(isViewersTurn(combat(5), new Set(['t1']))).toBe(false);
    expect(isViewersTurn(combat(-1), new Set(['t1']))).toBe(false);
  });

  it('is false when the viewer owns nothing', () => {
    expect(isViewersTurn(combat(0), new Set())).toBe(false);
  });

  it('is false for a missing initiative or owned list', () => {
    expect(isViewersTurn(undefined, new Set(['t1']))).toBe(false);
    expect(isViewersTurn(combat(0), undefined)).toBe(false);
  });

  it('accepts an array of ids', () => {
    expect(isViewersTurn(combat(1), ['t2'])).toBe(true);
  });

  it('is false when the current entry has no token', () => {
    const init = { active: true, round: 1, current_index: 0, order: [{ id: 'e9', name: 'Ghost' }] };
    expect(isViewersTurn(init, new Set([undefined]))).toBe(false);
  });
});

describe('ownedTokenIds', () => {
  const tokens = new Map([
    ['t1', { owner_user_id: ME }],
    ['t2', { owner_user_id: '@other:m' }],
    ['t3', { owner_user_id: null }],
    ['t4', { owner_user_id: ME }],
  ]);

  it('collects the ids of tokens the user owns', () => {
    expect([...ownedTokenIds(tokens, ME)].sort()).toEqual(['t1', 't4']);
  });

  it('is empty without a user id', () => {
    expect(ownedTokenIds(tokens, undefined).size).toBe(0);
    expect(ownedTokenIds(tokens, null).size).toBe(0);
  });
});

function makeUi({ tokens = { t1: ME, t2: '@other:m' } } = {}) {
  return /** @type {any} */ ({
    nextTurn: vi.fn(() => Promise.resolve()),
    state: {
      widgetManager: { userId: ME },
      tokens: new Map(Object.entries(tokens).map(([id, owner]) => [id, { owner_user_id: owner }])),
    },
  });
}

describe('YourTurnBanner', () => {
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

  const text = () => host.querySelector('[data-your-turn-banner]')?.textContent ?? '';

  it('says which round it is on the viewer turn', () => {
    initiativeSignal.value = combat(0, 2);
    render(h(YourTurnBanner, { ui: makeUi() }), host);
    expect(text()).toContain('Round 2: it is your turn');
  });

  it('is absent on someone else turn', () => {
    initiativeSignal.value = combat(1);
    render(h(YourTurnBanner, { ui: makeUi() }), host);
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();
  });

  it('is absent when combat is not running', () => {
    initiativeSignal.value = { ...combat(0), active: false };
    render(h(YourTurnBanner, { ui: makeUi() }), host);
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();
  });

  it('counts round zero as round 1, as the initiative strip does', () => {
    initiativeSignal.value = combat(0, 0);
    render(h(YourTurnBanner, { ui: makeUi() }), host);
    expect(text()).toContain('Round 1: it is your turn');
  });

  it('appears and disappears as the turn moves', () => {
    const ui = makeUi();
    initiativeSignal.value = combat(1);
    render(h(YourTurnBanner, { ui }), host);
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();

    act(() => { initiativeSignal.value = combat(0); });
    expect(text()).toContain('it is your turn');

    act(() => { initiativeSignal.value = combat(1); });
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();
  });

  it('offers End my turn as a real button that calls the turn flow', () => {
    const ui = makeUi();
    initiativeSignal.value = combat(0);
    render(h(YourTurnBanner, { ui }), host);
    const btn = /** @type {HTMLButtonElement} */ (host.querySelector('[data-your-turn-banner] button'));
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.type).toBe('button');
    expect(btn.textContent).toBe('End my turn');
    expect(btn.tabIndex).toBeGreaterThanOrEqual(0);
    expect(btn.disabled).toBe(false);
    btn.click();
    expect(ui.nextTurn).toHaveBeenCalledTimes(1);
  });

  it('ignores a second click while the first turn change is still saving', async () => {
    let finish;
    const ui = makeUi();
    ui.nextTurn = vi.fn(() => new Promise((resolveSave) => { finish = resolveSave; }));
    initiativeSignal.value = combat(0);
    render(h(YourTurnBanner, { ui }), host);
    const btn = /** @type {HTMLButtonElement} */ (host.querySelector('[data-your-turn-banner] button'));
    btn.click();
    btn.click();
    expect(ui.nextTurn).toHaveBeenCalledTimes(1);

    await act(async () => { finish(); });
    btn.click();
    expect(ui.nextTurn).toHaveBeenCalledTimes(2);
  });

  it('is absent for the GM even when the GM owns the current token', () => {
    const ui = makeUi();
    ui.state.isGM = () => true;
    initiativeSignal.value = combat(0);
    render(h(YourTurnBanner, { ui }), host);
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();
  });

  it('is shown to a player whose isGM reads false', () => {
    const ui = makeUi();
    ui.state.isGM = () => false;
    initiativeSignal.value = combat(0);
    render(h(YourTurnBanner, { ui }), host);
    expect(text()).toContain('it is your turn');
  });

  it('is absent when the viewer owns no token', () => {
    initiativeSignal.value = combat(0);
    render(h(YourTurnBanner, { ui: makeUi({ tokens: { t1: '@other:m' } }) }), host);
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();
  });
});

describe('YourTurnBanner focus', () => {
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

  const map = (withStrip) => h('div', { class: 'almanac-map', tabindex: -1 }, [
    withStrip && h('div', { class: 'combat-init-strip', tabindex: -1, key: 'strip' }),
    h(YourTurnBanner, { ui: makeUi(), key: 'banner' }),
  ]);
  const endTurnButton = () => /** @type {HTMLButtonElement} */ (host.querySelector('[data-your-turn-banner] button'));

  it('moves focus to the initiative strip when the banner goes away', () => {
    initiativeSignal.value = combat(0);
    render(map(true), host);
    endTurnButton().focus();
    expect(document.activeElement).toBe(endTurnButton());

    act(() => { initiativeSignal.value = combat(1); });
    expect(host.querySelector('[data-your-turn-banner]')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('.combat-init-strip'));
  });

  it('falls back to the map region when there is no strip', () => {
    initiativeSignal.value = combat(0);
    render(map(false), host);
    endTurnButton().focus();

    act(() => { initiativeSignal.value = combat(1); });
    expect(document.activeElement).toBe(host.querySelector('.almanac-map'));
  });

  it('leaves focus alone when it was somewhere else', () => {
    initiativeSignal.value = combat(0);
    render(map(true), host);
    const other = document.createElement('button');
    document.body.appendChild(other);
    other.focus();

    act(() => { initiativeSignal.value = combat(1); });
    expect(document.activeElement).toBe(other);
    other.remove();
  });
});

describe('your-turn banner styles', () => {
  const css = readFileSync(resolve(import.meta.dirname, '..', 'styles.css'), 'utf8');
  const rules = css.split('}').filter((block) => block.includes('.map-turn-banner'));

  it('has rules in the stylesheet', () => {
    expect(rules.length).toBeGreaterThan(0);
  });

  it('colors come from tokens, not literals', () => {
    for (const block of rules) {
      expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(block).not.toMatch(/\brgba?\(/);
    }
  });

  it('only animates when the user has not asked for reduced motion', () => {
    const animated = [...css.matchAll(/\.map-turn-banner[^{}]*\{[^}]*(animation|transition)/g)];
    for (const match of animated) {
      const before = css.slice(0, match.index);
      const lastMedia = before.lastIndexOf('@media');
      const lastClose = before.lastIndexOf('\n}');
      expect(lastMedia).toBeGreaterThan(-1);
      expect(lastMedia).toBeGreaterThan(lastClose);
      expect(css.slice(lastMedia, lastMedia + 60)).toContain('prefers-reduced-motion: no-preference');
    }
  });
});
