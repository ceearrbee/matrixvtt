/**
 * The Classic look is today's interface and must not drift while the Table
 * look is built. The snapshots were recorded before the shell was split out
 * of App.jsx.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import './helpers/classic-look.js';

vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/Header.jsx', () => ({
  Header: ({ channelsOpen, sheetOpen, onToggleChannels, onToggleSheet }) => h('div', { 'data-stub': 'header' }, [
    h('button', { 'data-toggle': 'channels', 'aria-expanded': String(channelsOpen), onClick: onToggleChannels }),
    h('button', { 'data-toggle': 'sheet', 'aria-expanded': String(sheetOpen), onClick: onToggleSheet }),
  ]),
}));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('div', { 'data-stub': 'dice' }) }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => h('div', { 'data-stub': 'initiative' }) }));
vi.mock('../ui/YourTurnBanner.jsx', () => ({ YourTurnBanner: () => h('div', { 'data-stub': 'your-turn' }) }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/LeftIndex.jsx', () => ({ LeftIndex: () => h('div', { 'data-stub': 'left-index' }) }));
vi.mock('../ui/mode-registry.js', async (orig) => ({
  ...(await orig()),
  railFor: (phase) => () => h('div', { 'data-stub': `rail-${phase}` }),
}));
vi.mock('../ui/sync/DebugBar.jsx', () => ({ DebugBar: () => h('div', { 'data-stub': 'debug' }) }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => h('div', { 'data-stub': 'sync' }) }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => h('div', { 'data-stub': 'docs' }) }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => h('div', { 'data-stub': 'popups' }) }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({ ArrivalSurfaces: () => h('div', { 'data-stub': 'arrival' }) }));
vi.mock('../ui/tour/Tour.jsx', () => ({ TourHost: () => h('div', { 'data-stub': 'tour' }) }));
vi.mock('../ui/FirstUseHints.jsx', () => ({ FirstUseHints: () => h('div', { 'data-stub': 'hints' }) }));

const { App } = await import('../ui/App.jsx');
const {
  tablePhaseSignal, debugModeSignal, focusModeSignal, companionCollapsedSignal,
  mobilePaneSignal, mobilePaneChosenSignal, phoneDockExpandedSignal,
} = await import('../state/ui-signals.js');
const { UI_MODES } = await import('../utils/constants.js');

function makeUi({ isGM, combat = false }) {
  return /** @type {any} */ ({
    state: { isGM: () => isGM, map: { id: 'm-1' }, initiative: { active: combat, order: [] } },
    widgetManager: { userId: '@me:m', roomId: '!r:m' },
  });
}

function setWidth(isPhone) {
  vi.stubGlobal('matchMedia', () => ({
    matches: isPhone, addEventListener() {}, removeEventListener() {},
  }));
}

function resetSignals() {
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
  debugModeSignal.value = false;
  focusModeSignal.value = false;
  companionCollapsedSignal.value = false;
  mobilePaneSignal.value = 'chat';
  mobilePaneChosenSignal.value = false;
  phoneDockExpandedSignal.value = false;
}

describe('Classic shell markup', () => {
  beforeEach(() => { resetSignals(); setWidth(false); });
  afterEach(() => { cleanup(); resetSignals(); vi.unstubAllGlobals(); });

  it('is unchanged for a player on desktop', () => {
    const { container } = render(h(App, { ui: makeUi({ isGM: false }) }));
    expect(container.innerHTML).toMatchSnapshot();
  });

  it('is unchanged for a GM in a fight with the debug bar and focus mode on', () => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    debugModeSignal.value = true;
    focusModeSignal.value = true;
    const { container } = render(h(App, { ui: makeUi({ isGM: true, combat: true }) }));
    expect(container.innerHTML).toMatchSnapshot();
  });

  it('is unchanged for a player on a phone', () => {
    setWidth(true);
    const { container } = render(h(App, { ui: makeUi({ isGM: false }) }));
    expect(container.innerHTML).toMatchSnapshot();
  });

  it('is unchanged with both drawers open', () => {
    const { container } = render(h(App, { ui: makeUi({ isGM: true }) }));
    fireEvent.click(container.querySelector('[data-toggle="channels"]'));
    fireEvent.click(container.querySelector('[data-toggle="sheet"]'));
    expect(container.innerHTML).toMatchSnapshot();
  });
});
