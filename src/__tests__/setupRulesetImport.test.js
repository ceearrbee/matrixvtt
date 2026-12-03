// A ruleset file picked in setup goes through validateRuleset. An invalid
// one is refused with a notice and never reaches the campaign settings.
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
vi.mock('../state/yjs-snapshot-publish.js', () => ({ publishYjsSnapshot: vi.fn().mockResolvedValue(true) }));

import { runSetupFlow } from '../ui/setup/save-flow.js';

function makeUi() {
  return /** @type {any} */ ({
    state: {
      setCleaningUp: vi.fn(),
      initBlankCampaign: vi.fn(),
      sendStateEvent: vi.fn().mockResolvedValue(undefined),
      settings: { name: 'Test', system: 'dnd5e', gm_user_ids: ['@gm:hs'], systemConfig: { keep: true } },
    },
    widgetManager: { userId: '@gm:hs' },
    activityLog: [],
    _seenLogEventIds: new Set(),
    _toast: vi.fn(),
    updateMapPanel: vi.fn(),
  });
}

const file = (data) => ({ text: async () => JSON.stringify(data) });
const ruleset = (extra = {}) => ({
  vtt_export_type: 'ruleset',
  system: 'homebrew',
  meta: { name: 'Homebrew' },
  attributes: [{ key: 'grit', label: 'Grit' }],
  dice: { check: '1d20' },
  ...extra,
});

beforeEach(() => vi.clearAllMocks());

describe('setup ruleset import', () => {
  it('refuses a ruleset whose character_wizard declares no steps', async () => {
    expectConsoleError(/Ruleset import failed/);
    const ui = makeUi();
    const bad = ruleset({ character_wizard: { steps: [] } });
    await runSetupFlow(ui, { kind: 'blank', imports: { ruleset: file(bad) } }, vi.fn());
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('Ruleset import failed'), 'error');
    expect(ui._toast.mock.calls[0][0]).toContain('character_wizard.steps must not be empty');
    expect(ui.state.settings.systemConfig).toEqual({ keep: true });
    expect(ui.state.settings.system).toBe('dnd5e');
  });

  it('refuses a ruleset with no attributes', async () => {
    expectConsoleError(/Ruleset import failed/);
    const ui = makeUi();
    await runSetupFlow(ui, { kind: 'blank', imports: { ruleset: file(ruleset({ attributes: [] })) } }, vi.fn());
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('Ruleset import failed'), 'error');
    expect(ui.state.settings.systemConfig).toEqual({ keep: true });
  });

  it('applies a valid ruleset', async () => {
    const ui = makeUi();
    await runSetupFlow(ui, { kind: 'blank', imports: { ruleset: file(ruleset()) } }, vi.fn());
    expect(ui.state.settings.system).toBe('homebrew');
    expect(ui.state.settings.systemConfig.meta.name).toBe('Homebrew');
  });
});
