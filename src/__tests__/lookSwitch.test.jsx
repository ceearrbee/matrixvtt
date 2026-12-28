/** App picks the shell, and changing the look never leaves two map renderers alive. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render as preactRender } from 'preact';
import { render, cleanup, act, waitFor, fireEvent } from '@testing-library/preact';

const { live } = vi.hoisted(() => ({ live: new Set() }));

vi.mock('../map-renderer.js', () => ({
  MapRenderer: class {
    constructor() { live.add(this); }
    render() {}
    destroy() { live.delete(this); }
  },
}));
vi.mock('../ui/MapStrip.jsx', async () => {
  const { MapCanvas } = await import('../ui/MapCanvas.jsx');
  return { MapStrip: ({ ui }) => h(MapCanvas, { ui }) };
});
vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/Header.jsx', () => ({ Header: () => h('div', { 'data-stub': 'header' }) }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('div', { 'data-stub': 'dice' }) }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => null }));
vi.mock('../ui/YourTurnBanner.jsx', () => ({ YourTurnBanner: () => null }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/LeftIndex.jsx', () => ({ LeftIndex: () => null }));
vi.mock('../ui/mode-registry.js', async (orig) => ({ ...(await orig()), railFor: () => () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => null }));
vi.mock('../ui/table/DiceRow.jsx', () => ({ DiceRow: () => null }));
vi.mock('../ui/FirstUseHints.jsx', () => ({ FirstUseHints: () => null }));
vi.mock('../ui/table/guide/TableHints.jsx', () => ({ TableHints: () => null }));

const { App, mountApp } = await import('../ui/App.jsx');
// Loaded up front: on a busy machine the first lazy load outlasts waitFor's second.
await import('../ui/table/TableShell.jsx');
const { lookSignal, themeSignal } = await import('../state/ui-signals.js');
const { activeMapIdSignal } = await import('../state/signals.js');
const { LOOKS } = await import('../utils/ui-constants.js');

function makeUi() {
  return /** @type {any} */ ({
    state: {
      isGM: () => false, map: { id: 'm-1' }, initiative: { active: false, order: [] },
      characters: new Map(), getCurrentCharacter: () => null,
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m' },
  });
}

const setLook = (look) => act(() => { lookSignal.value = look; });
const tableRoot = (c) => c.querySelector('[data-shell="table"]');
const classicRoot = (c) => c.querySelector('[data-shell="conversation"]');

describe('look switch', () => {
  beforeEach(() => {
    live.clear();
    activeMapIdSignal.value = 'm-1';
    lookSignal.value = LOOKS.CLASSIC;
    themeSignal.value = 'auto';
  });
  afterEach(() => {
    cleanup();
    activeMapIdSignal.value = null;
    lookSignal.value = LOOKS.CLASSIC;
    themeSignal.value = 'auto';
  });

  it('keeps one live map renderer through Classic, Table, Classic, Table', async () => {
    const ui = makeUi();
    const { container } = render(h(App, { ui }));
    expect(classicRoot(container)).not.toBeNull();
    expect(live.size).toBe(1);

    for (const look of [LOOKS.TABLE, LOOKS.CLASSIC, LOOKS.TABLE]) {
      setLook(look);
      const root = look === LOOKS.TABLE ? tableRoot : classicRoot;
      await waitFor(() => expect(root(container)).not.toBeNull());
      expect(container.querySelectorAll('.vt-root')).toHaveLength(1);
      await waitFor(() => expect(live.size).toBe(1));
      expect([...live][0]).toBe(ui.mapRenderer);
      expect(ui.state.mapRenderer).toBe(ui.mapRenderer);
    }
  });

  it('opens Table at startup without building Classic first', async () => {
    lookSignal.value = LOOKS.TABLE;
    const { container } = render(h(App, { ui: makeUi() }));
    expect(classicRoot(container)).toBeNull();
    await waitFor(() => expect(tableRoot(container)).not.toBeNull());
    await waitFor(() => expect(live.size).toBe(1));
  });

  it('clears the page’s own loader once Table is up', async () => {
    lookSignal.value = LOOKS.TABLE;
    const page = document.createElement('div');
    page.innerHTML = '<div class="vtt-loading"><div class="loading-spinner"></div><p>Connecting…</p></div>';
    mountApp(page, makeUi());
    expect(page.querySelectorAll('.vtt-loading')).toHaveLength(1);
    await waitFor(() => expect(tableRoot(page)).not.toBeNull());
    expect(page.querySelector('.vtt-loading')).toBeNull();
    preactRender(null, page);
  });

  it('keeps the story, the composer and the screen-reader regions in Table', async () => {
    const { container } = render(h(App, { ui: makeUi() }));
    setLook(LOOKS.TABLE);
    await waitFor(() => expect(tableRoot(container)).not.toBeNull());
    for (const sel of ['[data-stub="log"]', '[data-stub="dice"]',
      '#vtt-sr-announcements', '#vtt-sr-critical']) {
      expect(container.querySelectorAll(sel), sel).toHaveLength(1);
    }
  });

  it('reaches Settings from its campaign menu, the way back to Classic', async () => {
    const ui = { ...makeUi(), openSettings: vi.fn() };
    const { container, getByRole } = render(h(App, { ui }));
    setLook(LOOKS.TABLE);
    await waitFor(() => expect(tableRoot(container)).not.toBeNull());
    fireEvent.click(getByRole('button', { name: 'Campaign, menu' }));
    fireEvent.click(getByRole('menuitem', { name: 'Settings' }));
    expect(ui.openSettings).toHaveBeenCalledTimes(1);
  });

  it('opens Classic while the Nondescript theme is on', async () => {
    const { container } = render(h(App, { ui: makeUi() }));
    setLook(LOOKS.TABLE);
    await waitFor(() => expect(tableRoot(container)).not.toBeNull());
    act(() => { themeSignal.value = 'nondescript'; });
    expect(classicRoot(container)).not.toBeNull();
    expect(tableRoot(container)).toBeNull();
  });
});
