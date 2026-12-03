// Finishing campaign setup opens the invite modal once for the new GM;
// a failed setup opens nothing.
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../state/campaign-sync.js', () => ({ importCampaign: vi.fn() }));
vi.mock('../ui/progress-modal.js', () => ({
  runWithProgress: async (phases) => { for (const p of phases) await p.run(() => {}, () => {}); },
  waitForQueueDrain: async () => {},
}));
vi.mock('../ui/setup-tombstone.js', () => ({
  tombstoneStaleEvents: vi.fn().mockResolvedValue(undefined),
  _fetchStaleVttEvents: vi.fn().mockResolvedValue([]),
}));
vi.mock('../ui/setup-persistence.js', () => ({
  saveInitialState: vi.fn().mockResolvedValue(undefined),
  verifyInitialSave: vi.fn().mockResolvedValue({ verified: true, discrepancies: [] }),
  countInitialSaveSteps: () => 0,
}));
vi.mock('../state/yjs-snapshot-publish.js', () => ({ publishYjsSnapshot: vi.fn() }));
vi.mock('../ui/InvitePlayerModal.jsx', () => ({ showInvitePlayerModal: vi.fn() }));

import { runSetupFlow } from '../ui/setup/save-flow.js';
import { publishYjsSnapshot } from '../state/yjs-snapshot-publish.js';
import { showInvitePlayerModal } from '../ui/InvitePlayerModal.jsx';

function makeUi() {
  return /** @type {any} */ ({
    state: {
      setCleaningUp: vi.fn(),
      initBlankCampaign: vi.fn(),
      sendStateEvent: vi.fn().mockResolvedValue(undefined),
      settings: { name: 'Test Campaign', gm_user_ids: ['@gm:hs'], systemConfig: {} },
    },
    widgetManager: { userId: '@gm:hs', roomId: '!room:hs' },
    activityLog: [],
    _seenLogEventIds: new Set(),
    _toast: vi.fn(),
    updateMapPanel: vi.fn(),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('setup and the invite modal', () => {
  it('opens the invite modal once after setup finishes', async () => {
    vi.mocked(publishYjsSnapshot).mockResolvedValue(true);
    const ui = makeUi();
    await runSetupFlow(ui, { kind: 'blank' }, vi.fn());
    expect(showInvitePlayerModal).toHaveBeenCalledTimes(1);
    expect(showInvitePlayerModal).toHaveBeenCalledWith(ui);
  });

  it('opens nothing when the save fails', async () => {
    vi.mocked(publishYjsSnapshot).mockResolvedValue(false);
    await expect(runSetupFlow(makeUi(), { kind: 'blank' }, vi.fn())).rejects.toThrow();
    expect(showInvitePlayerModal).not.toHaveBeenCalled();
  });
});
