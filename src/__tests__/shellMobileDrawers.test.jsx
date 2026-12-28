/**
 * Classic shell no longer mounts dead mobile drawer toggles or scrim.
 * Phone navigation uses MobileTabBar + data-mobile-pane.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import './helpers/classic-look.js';

vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/Header.jsx', () => ({ Header: () => h('div', { 'data-stub': 'header' }) }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => h('div', { 'data-stub': 'dice' }) }));
vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => h('div', { 'data-stub': 'companion' }) }));
vi.mock('../ui/LeftIndex.jsx', () => ({ LeftIndex: () => h('div', { 'data-stub': 'left-index' }) }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => h('div', { 'data-stub': 'init' }) }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => h('div', { 'data-stub': 'map' }) }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', { 'data-stub': 'log' }) }));
vi.mock('../ui/ChannelsRail.jsx', () => ({ ChannelsRail: () => h('div', { 'data-stub': 'channels' }) }));
vi.mock('../ui/sync/DebugBar.jsx', () => ({ DebugBar: () => h('div', { 'data-stub': 'debug' }) }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => h('div', { 'data-stub': 'docs' }) }));

const { App } = await import('../ui/App.jsx');

function mkUi() {
  return /** @type {any} */ ({
    state: {
      initiative: { active: false },
      isGM: () => false,
    },
    _debugMode: false,
    widgetManager: { userId: '@u:s', roomId: '!r:s' },
  });
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); });

describe('shell legacy mobile drawers removed', () => {
  it('omits removed drawer attributes, toggles, and scrim', () => {
    const { container } = render(h(App, { ui: mkUi() }));
    const shell = container.querySelector('.shell');
    expect(shell.hasAttribute('data-channels-open')).toBe(false);
    expect(shell.hasAttribute('data-sheet-open')).toBe(false);
    expect(container.querySelector('.shell__mobile-toggle')).toBeNull();
    expect(container.querySelector('.shell__scrim')).toBeNull();
  });
});
