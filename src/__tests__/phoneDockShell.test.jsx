/** A player on a phone lands on the map with a chat dock under it. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import fs from 'node:fs';
import { signal } from '@preact/signals';
import './helpers/classic-look.js';

vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/Header.jsx', () => ({ Header: () => null }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('div', { 'data-stub': 'dice' }) }));
vi.mock('../ui/LeftIndex.jsx', () => ({ LeftIndex: () => null }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map-strip' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/FirstUseHints.jsx', () => ({ FirstUseHints: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/mode-registry.js', async (orig) => ({
  ...(await orig()),
  railFor: () => () => null,
}));

const { App } = await import('../ui/App.jsx');
const { mobilePaneSignal, mobilePaneChosenSignal, phoneDockExpandedSignal } =
  await import('../state/ui-signals.js');

// state.map reads signals in production, so the stub does too.
function makeUi({ isGM = false, hasMap = true } = {}) {
  const map = signal(hasMap ? { id: 'm-1' } : null);
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      get map() { return map.value; },
      initiative: { active: false, order: [] },
    },
    setMap: (m) => { map.value = m; },
    widgetManager: { userId: '@me:m', roomId: '!r:m' },
  });
}

function phone(matches) {
  vi.stubGlobal('matchMedia', () => ({
    matches, addEventListener() {}, removeEventListener() {},
  }));
}

const shell = (c) => c.querySelector('.shell');

describe('phone player layout in the shell', () => {
  beforeEach(() => {
    mobilePaneSignal.value = 'chat';
    mobilePaneChosenSignal.value = false;
    phoneDockExpandedSignal.value = false;
    phone(true);
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('opens a player with a map on the Map pane with the dock collapsed', () => {
    const { container } = render(h(App, { ui: makeUi() }));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('map');
    expect(shell(container).getAttribute('data-phone-dock')).toBe('collapsed');
    expect(container.querySelector('.chronicle [data-phone-dock-handle]')).not.toBeNull();
    expect(container.querySelector('.chronicle [data-stub="dice"]')).not.toBeNull();
    expect(container.querySelector('.chronicle [data-stub="log"]')).not.toBeNull();
  });

  it('puts the handle ahead of the log so it is the first stop in the dock', () => {
    const { container } = render(h(App, { ui: makeUi() }));
    const kids = [...container.querySelector('.chronicle').children];
    expect(kids[0].hasAttribute('data-phone-dock-handle')).toBe(true);
  });

  it('reports expanded once the handle opens it', () => {
    const { container } = render(h(App, { ui: makeUi() }));
    fireEvent.click(container.querySelector('[data-phone-dock-handle]'));
    expect(shell(container).getAttribute('data-phone-dock')).toBe('expanded');
  });

  it('stays on Chat while a player has no map to look at', () => {
    const { container } = render(h(App, { ui: makeUi({ hasMap: false }) }));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('chat');
    expect(container.querySelector('[data-phone-dock-handle]')).toBeNull();
  });

  it('moves to the map when the map arrives', () => {
    const ui = makeUi({ hasMap: false });
    const { container } = render(h(App, { ui }));
    act(() => ui.setMap({ id: 'm-1' }));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('map');
  });

  it('gives a GM with a map the same map-first dock as a player', () => {
    const { container } = render(h(App, { ui: makeUi({ isGM: true }) }));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('map');
    expect(shell(container).getAttribute('data-phone-dock')).toBe('collapsed');
    expect(container.querySelector('.chronicle [data-phone-dock-handle]')).not.toBeNull();
    expect(container.querySelector('.chronicle [data-stub="dice"]')).not.toBeNull();
  });

  it('keeps a GM on Chat until a map exists, then moves to the map', () => {
    const ui = makeUi({ isGM: true, hasMap: false });
    const { container } = render(h(App, { ui }));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('chat');
    expect(container.querySelector('[data-phone-dock-handle]')).toBeNull();
    act(() => ui.setMap({ id: 'm-1' }));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('map');
  });

  it('keeps the GM map tools and every tab on the GM map pane', () => {
    const { container } = render(h(App, { ui: makeUi({ isGM: true }) }));
    expect(container.querySelector('.almanac-map [data-stub="map-strip"]')).not.toBeNull();
    const tabs = [...container.querySelectorAll('[data-mobile-tab]')].map((b) => b.getAttribute('data-mobile-tab'));
    expect(tabs).toEqual(['chat', 'map', 'panel', 'journal']);
  });

  it('lets a GM reach the Panel pane, where the combat tab lives', () => {
    const { container } = render(h(App, { ui: makeUi({ isGM: true }) }));
    fireEvent.click(container.querySelector('[data-mobile-tab="panel"]'));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('panel');
    expect(container.querySelector('[data-phone-dock-handle]')).toBeNull();
  });

  it('leaves desktop alone', () => {
    phone(false);
    const { container } = render(h(App, { ui: makeUi() }));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('chat');
    expect(shell(container).hasAttribute('data-phone-dock')).toBe(false);
  });

  it('keeps the tab bar in charge: Chat shows the full log, no handle', () => {
    const { container } = render(h(App, { ui: makeUi() }));
    fireEvent.click(container.querySelector('[data-mobile-tab="chat"]'));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('chat');
    expect(container.querySelector('[data-phone-dock-handle]')).toBeNull();
    expect(container.querySelector('[data-mobile-tab="chat"]').getAttribute('aria-current')).toBe('page');
  });

  it('marks Map as the current tab on arrival and lets Panel and Journal through', () => {
    const { container } = render(h(App, { ui: makeUi() }));
    expect(container.querySelector('[data-mobile-tab="map"]').getAttribute('aria-current')).toBe('page');
    fireEvent.click(container.querySelector('[data-mobile-tab="journal"]'));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('journal');
    fireEvent.click(container.querySelector('[data-mobile-tab="map"]'));
    expect(shell(container).getAttribute('data-mobile-pane')).toBe('map');
  });
});

describe('phone dock styles', () => {
  const css = fs.readFileSync('src/styles.css', 'utf8');
  const phoneBlock = css.slice(css.indexOf('Mobile: bottom-tab, one-pane shell'));

  it('shows the chronicle again on the Map pane only when the dock is on', () => {
    expect(phoneBlock).toMatch(/\.shell\[data-phone-dock\]\[data-mobile-pane="map"\] \.chronicle \{/);
  });

  it('lets the dice popover escape the dock', () => {
    const rule = phoneBlock.match(/\.shell\[data-phone-dock\]\[data-mobile-pane="map"\] \.chronicle \{[^}]*\}/)[0];
    expect(rule).toContain('overflow: visible');
  });

  it('only animates the dock when motion is welcome', () => {
    const at = css.indexOf('@media (prefers-reduced-motion: no-preference) {\n    .shell[data-phone-dock]');
    expect(at).toBeGreaterThan(-1);
    const motion = css.slice(at, css.indexOf('\n  }\n', css.indexOf('.phone-dock__caret { transition', at)) + 5);
    expect(motion).toContain('transition: height');
    const rest = css.replace(motion, '');
    const phoneRules = rest.match(/[^{}]*phone-dock[^{}]*\{[^}]*\}/g) ?? [];
    expect(phoneRules.length).toBeGreaterThan(5);
    expect(phoneRules.filter((r) => r.includes('transition'))).toEqual([]);
  });
});
