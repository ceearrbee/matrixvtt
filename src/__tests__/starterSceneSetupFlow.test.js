import { describe, it, expect, vi } from 'vitest';

vi.mock('../state/campaign-sync.js', () => ({ importCampaign: vi.fn() }));
vi.mock('../ui/progress-modal.js', () => ({
  runWithProgress: async () => {},
  waitForQueueDrain: async () => {},
}));
vi.mock('../ui/setup-tombstone.js', () => ({
  tombstoneStaleEvents: vi.fn(),
  _fetchStaleVttEvents: vi.fn().mockResolvedValue([]),
}));
vi.mock('../ui/setup-persistence.js', () => ({
  saveInitialState: vi.fn(), verifyInitialSave: vi.fn(), countInitialSaveSteps: () => 0,
}));
vi.mock('../state/campaign-listing.js', () => ({ publishListedSettings: vi.fn() }));
vi.mock('../ui/InvitePlayerModal.jsx', () => ({ showInvitePlayerModal: vi.fn() }));

import { runSetupFlow } from '../ui/setup/save-flow.js';

const makeUi = () => /** @type {any} */ ({
  state: { setCleaningUp: vi.fn(), initBlankCampaign: vi.fn(), settings: {} },
  widgetManager: {}, _toast: vi.fn(), updateMapPanel: vi.fn(),
});

describe('runSetupFlow sample scene', () => {
  it('asks for the sample scene when the choice says so', async () => {
    const ui = makeUi();
    await runSetupFlow(ui, { kind: 'blank', campaignName: 'Camp', gameSystem: 'fate', starterScene: true }, vi.fn());
    expect(ui.state.initBlankCampaign).toHaveBeenCalledWith('Camp', 'fate', expect.objectContaining({ starterScene: true }));
  });

  it('leaves it out by default', async () => {
    const ui = makeUi();
    await runSetupFlow(ui, { kind: 'blank', campaignName: 'Camp', gameSystem: 'fate' }, vi.fn());
    expect(ui.state.initBlankCampaign).toHaveBeenCalledWith('Camp', 'fate', expect.objectContaining({ starterScene: false }));
  });
});
