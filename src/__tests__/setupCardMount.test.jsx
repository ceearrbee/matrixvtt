/** The shell mounts the setup card for a GM in a room with no campaign, and only then. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, waitFor } from '@testing-library/preact';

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
vi.mock('../utils/room-snapshot-probe.js', () => ({ probeRoomSnapshotState: async () => 'absent' }));

import { App } from '../ui/App.jsx';
import { resetUiSignals } from '../state/ui-signals.js';
import './helpers/classic-look.js';

function makeUi({ isGM, settings }) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      yjs: { settingsMap: settings },
      initiative: { active: false, order: [] },
      roomMembers: [],
      maps: new Map(), tokens: new Map(), characters: new Map(),
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m', getApi: () => ({}) },
    switchTab: () => {},
    showFirstTimeSetup: vi.fn(),
  });
}

describe('setup card in the shell', () => {
  beforeEach(() => { localStorage.clear(); resetUiSignals(); });
  afterEach(cleanup);

  const settle = () => new Promise((r) => setTimeout(r, 0));

  it('shows for a GM when the server confirms the room has no campaign', async () => {
    const { container } = render(h(App, { ui: makeUi({ isGM: true, settings: new Map() }) }));
    await waitFor(() => expect(container.querySelector('.setup-card')).not.toBeNull());
    expect(container.textContent).toContain('You run this room');
  });

  it('is absent for a GM when the room has a campaign', async () => {
    const settings = new Map([['name', 'Lich']]);
    const { container } = render(h(App, { ui: makeUi({ isGM: true, settings }) }));
    await settle();
    expect(container.querySelector('.setup-card')).toBeNull();
  });

  it('is absent for a player in a room with no campaign', async () => {
    const { container } = render(h(App, { ui: makeUi({ isGM: false, settings: new Map() }) }));
    await settle();
    expect(container.querySelector('.setup-card')).toBeNull();
  });
});
