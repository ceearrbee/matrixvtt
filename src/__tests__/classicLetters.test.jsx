/** Classic shows a handout for one player as a docked notice, as the Table look does. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

const nothing = vi.hoisted(() => (name) => () => ({ [name]: () => null }));
vi.mock('../ui/Header.jsx', nothing('Header'));
vi.mock('../ui/DiceBar.jsx', nothing('DiceBar'));
vi.mock('../ui/InitiativeBar.jsx', nothing('InitiativeBar'));
vi.mock('../ui/YourTurnBanner.jsx', nothing('YourTurnBanner'));
vi.mock('../ui/MapStrip.jsx', nothing('MapStrip'));
vi.mock('../ui/LogContainer.jsx', nothing('LogContainer'));
vi.mock('../ui/LeftIndex.jsx', nothing('LeftIndex'));
vi.mock('../ui/MobileTabBar.jsx', nothing('MobileTabBar'));
vi.mock('../ui/PhoneDockHandle.jsx', nothing('PhoneDockHandle'));
vi.mock('../ui/sync/DebugBar.jsx', nothing('DebugBar'));
vi.mock('../ui/FloatingDoc.jsx', nothing('FloatingDocs'));
vi.mock('../ui/LegacyChatPopups.jsx', nothing('LegacyChatPopups'));
vi.mock('../ui/sync/SyncProgress.jsx', nothing('SyncProgress'));
vi.mock('../ui/ArrivalSurfaces.jsx', nothing('ArrivalSurfaces'));
vi.mock('../ui/tour/Tour.jsx', nothing('TourHost'));
vi.mock('../ui/FirstUseHints.jsx', nothing('FirstUseHints'));
vi.mock('../ui/mode-registry.js', () => ({ railFor: () => () => null }));

const { ClassicShell } = await import('../ui/ClassicShell.jsx');
const { handoutsSignal } = await import('../state/signals.js');

afterEach(() => { cleanup(); handoutsSignal.value = new Map(); localStorage.clear(); });

const ME = '@mara:m';
const ui = () => ({
  state: { isGM: () => false, initiative: { active: false }, map: null },
  widgetManager: { userId: ME, roomId: '!r:m' },
  openDoc: vi.fn(),
});

describe('Classic shell', () => {
  it('shows a handout given to this player as a notice that opens it', () => {
    handoutsSignal.value = new Map([['h-1', { id: 'h-1', title: 'Sealed letter', given_to: ME }]]);
    const shell = ui();
    const { container } = render(h(ClassicShell, { ui: shell }));
    const letter = container.querySelector('[data-shell="conversation"] .letter');
    expect(letter.textContent).toContain('Sealed letter');
    letter.click();
    expect(shell.openDoc).toHaveBeenCalledWith('handout', 'h-1');
  });

  it('shows nothing for a handout given to someone else', () => {
    handoutsSignal.value = new Map([['h-1', { id: 'h-1', title: 'Sealed letter', given_to: '@pip:m' }]]);
    expect(render(h(ClassicShell, { ui: ui() })).container.querySelector('.letter')).toBeNull();
  });
});
