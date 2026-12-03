/**
 * Single-click campaign creation: when DiscoveryScreen already collected
 * the campaign name and system (`ui._pendingCampaign`), renderUI starts
 * setup directly instead of opening SetupWizard for a second "Create
 * campaign" click. If auto-setup fails, it falls back to SetupWizard.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRunSetupFlow = vi.fn();

vi.mock('../ui/App.jsx', () => ({ mountApp: vi.fn() }));
vi.mock('../utils/room-snapshot-probe.js', () => ({
  probeRoomSnapshotState: vi.fn().mockResolvedValue('absent'),
}));
vi.mock('../ui/setup/save-flow.js', () => ({
  runSetupFlow: (...args) => mockRunSetupFlow(...args),
}));

const { renderUI } = await import('../ui/render-policy.js');

function makeUi(overrides = {}) {
  return /** @type {any} */ ({
    state: {
      map: null,
      tokens: new Map(), characters: new Map(), npcs: new Map(),
      items: new Map(), spells: new Map(), handouts: new Map(),
      tables: new Map(), maps: new Map(), walls: new Map(),
      templates: new Map(), pins: new Map(), lights: new Map(),
      pages: new Map(), drawings: [],
    },
    widgetManager: { userId: '@gm:hs', roomId: '!new:hs', getApi: () => null },
    _forceWizard: true,
    _pendingCampaign: { name: 'Lost Mines', system: 'fate' },
    restoreTheme: vi.fn(),
    _syncDisplayName: vi.fn(),
    showFirstTimeSetup: vi.fn(),
    _toast: vi.fn(),
    ...overrides,
  });
}

const flush = async () => {
  await new Promise((r) => requestAnimationFrame(r));
  await new Promise((r) => setTimeout(r, 0));
};

describe('renderUI single-click campaign creation', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    mockRunSetupFlow.mockReset();
  });

  it('runs setup directly without opening SetupWizard when _pendingCampaign is set', async () => {
    mockRunSetupFlow.mockImplementation(async (_ui, _choice, onDone) => {
      onDone();
    });
    const ui = makeUi();
    renderUI(ui);
    await flush();

    expect(mockRunSetupFlow).toHaveBeenCalledTimes(1);
    expect(mockRunSetupFlow.mock.calls[0][1]).toEqual({
      kind: 'blank',
      campaignName: 'Lost Mines',
      gameSystem: 'fate',
      starterScene: false,
      imports: {},
    });
    expect(ui.showFirstTimeSetup).not.toHaveBeenCalled();
    expect(ui._forceWizard).toBe(false);
    expect(ui._pendingCampaign).toBeNull();
  });

  it('falls back to SetupWizard if automatic setup fails', async () => {
    expectConsoleError(/Could not finish setting up/);
    mockRunSetupFlow.mockRejectedValueOnce(new Error('429 rate limited'));
    const ui = makeUi();
    renderUI(ui);
    await flush();

    expect(mockRunSetupFlow).toHaveBeenCalledTimes(1);
    expect(ui.showFirstTimeSetup).toHaveBeenCalledTimes(1);
  });

  it('tells the GM why setup stopped before the wizard opens', async () => {
    expectConsoleError(/Could not finish setting up/);
    mockRunSetupFlow.mockRejectedValueOnce(
      Object.assign(new Error('slow down'), { errcode: 'M_LIMIT_EXCEEDED' }));
    const ui = makeUi();
    renderUI(ui);
    await flush();

    expect(ui._toast).toHaveBeenCalledTimes(1);
    const [message, tone] = ui._toast.mock.calls[0];
    expect(message).toMatch(/Could not finish setting up/);
    expect(message).toMatch(/rate limit/i);
    expect(tone).toBe('error');
    expect(ui._toast.mock.invocationCallOrder[0])
      .toBeLessThan(ui.showFirstTimeSetup.mock.invocationCallOrder[0]);
  });
});
