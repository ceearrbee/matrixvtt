// Finishing campaign setup asks the new GM once if they want the tour;
// a failed setup asks nothing.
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

import { runSetupFlow } from '../ui/setup/save-flow.js';
import { publishYjsSnapshot } from '../state/yjs-snapshot-publish.js';
import { tourOfferSignal } from '../ui/tour/tour-state.js';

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
  tourOfferSignal.value = null;
});

describe('setup and the tour offer', () => {
  it('asks the GM once setup has finished', async () => {
    vi.mocked(publishYjsSnapshot).mockResolvedValue(true);
    await runSetupFlow(makeUi(), { kind: 'blank' }, vi.fn());
    expect(tourOfferSignal.value).toEqual({ roomId: '!room:hs' });
  });

  it('asks nothing when the save fails', async () => {
    vi.mocked(publishYjsSnapshot).mockResolvedValue(false);
    await expect(runSetupFlow(makeUi(), { kind: 'blank' }, vi.fn())).rejects.toThrow();
    expect(tourOfferSignal.value).toBeNull();
  });
});
