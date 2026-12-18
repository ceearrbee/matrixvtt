/** The shell mounts the tour offer and the tour itself. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act } from '@testing-library/preact';

vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => null }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => null }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => null }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => null }));
vi.mock('../ui/LeftIndex.jsx', () => ({ LeftIndex: () => null }));
vi.mock('../ui/Header.jsx', () => ({ Header: () => null }));
vi.mock('../ui/MobileTabBar.jsx', () => ({ MobileTabBar: () => null }));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/NextSteps.jsx', () => ({ NextSteps: () => null }));
vi.mock('../ui/RoomReadableNotice.jsx', () => ({
  RoomReadableNotice: () => null,
  useReadableNoticeSeen: () => ['1', () => {}],
}));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));
vi.mock('../ui/mode-registry.js', () => ({ railFor: () => () => null }));

import { App } from '../ui/App.jsx';
import { resetUiSignals } from '../state/ui-signals.js';
import { startTour, endTour } from '../ui/tour/tour-state.js';
import { dismissNextSteps, showNextStepsAgain } from '../ui/next-steps-session.js';
import './helpers/classic-look.js';

function makeUi() {
  return /** @type {any} */ ({
    state: {
      isGM: () => false,
      yjs: { settingsMap: new Map([['name', 'Lich']]) },
      initiative: { active: false, order: [] },
      roomMembers: [],
      maps: new Map(), tokens: new Map(), characters: new Map(),
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m' },
    switchTab: () => {},
  });
}

describe('tour in the shell', () => {
  beforeEach(() => {
    localStorage.clear(); resetUiSignals(); endTour();
    // The offer waits behind Next steps, which this shell test does not mount.
    dismissNextSteps('@me:m');
  });
  afterEach(() => { cleanup(); showNextStepsAgain('@me:m'); });

  it('offers the tour to a player in a room with a campaign', () => {
    const { container } = render(h(App, { ui: makeUi() }));
    expect(container.querySelector('.shell__chat .tour-offer')).not.toBeNull();
  });

  it('runs the tour over the shell when one starts', () => {
    const { container } = render(h(App, { ui: makeUi() }));
    const map = container.querySelector('[data-tour="map"]');
    map.getBoundingClientRect = () => /** @type {any} */ ({
      left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300,
    });
    act(() => { startTour(); });
    expect(document.querySelector('.tour-popover')).not.toBeNull();
  });
});
