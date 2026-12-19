// Campaign import refuses non-campaign files and asks for typed confirmation
// that names what gets replaced before touching any state.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from '@testing-library/preact';
import { attachIOMethods } from '../ui/io-wiring.js';
import { campaignImportError, campaignReplaceSummary, campaignImportedToast } from '../ui/campaign-import.js';
import { exportCampaign } from '../state/campaign-sync.js';

function fileOf(data) {
  return { text: async () => JSON.stringify(data) };
}

function makeState() {
  const two = new Map([['a', {}], ['b', {}]]);
  return {
    settings: { name: 'Keep' },
    maps: two,
    tokens: new Map([['t', {}]]),
    characters: new Map(),
    npcs: two,
    items: new Map(),
    spells: new Map(),
    handouts: new Map(),
    tables: new Map(),
    pins: new Map(),
    initiative: { order: [] },
  };
}

afterEach(() => { document.body.innerHTML = ''; });

describe('campaign import checks', () => {
  it('exports carry the campaign type marker', () => {
    expect(exportCampaign(makeState()).vtt_export_type).toBe('campaign');
  });

  it('rejects a ruleset file and accepts a campaign file', () => {
    expect(campaignImportError({ vtt_export_type: 'ruleset' })).toMatch(/not a campaign/i);
    expect(campaignImportError(null)).toMatch(/not a campaign/i);
    expect(campaignImportError({ vtt_export_type: 'campaign', settings: {}, maps: [] })).toBeNull();
  });

  it('accepts an older campaign export without the marker', () => {
    expect(campaignImportError({ version: 1, settings: {}, maps: [] })).toBeNull();
  });

  it('summarises what the import replaces', () => {
    const text = campaignReplaceSummary(makeState());
    expect(text).toContain('2 maps');
    expect(text).toContain('1 token');
    expect(text).toContain('2 NPCs');
    expect(text).not.toContain('0 ');
  });

  it('a wrong file type shows an error and changes nothing', async () => {
    const state = makeState();
    const ui = { state, _toast: vi.fn(), render: vi.fn() };
    attachIOMethods(ui);
    await ui.importCampaign(fileOf({ vtt_export_type: 'ruleset', attributes: [] }));
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/not a campaign/i), 'error');
    expect(state.settings.name).toBe('Keep');
  });

  it('a campaign file asks for typed confirmation before replacing anything', async () => {
    const state = makeState();
    const ui = { state, _toast: vi.fn(), render: vi.fn() };
    attachIOMethods(ui);
    let pending;
    await act(async () => {
      pending = ui.importCampaign(fileOf({ vtt_export_type: 'campaign', settings: { name: 'New' }, maps: [] }));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(document.querySelector('#campaign-import-confirm')).toBeTruthy();
    expect(document.querySelector('#campaign-import-confirm').textContent).toContain('2 maps');
    expect(state.settings.name).toBe('Keep');
    act(() => { document.querySelector('#campaign-import-confirm [data-modal-close], #campaign-import-confirm .modal-close').click(); });
    await pending;
    expect(state.settings.name).toBe('Keep');
  });

  it('reports success, or the entries it left out', () => {
    expect(campaignImportedToast({ skipped: 0 })).toEqual(['Campaign imported successfully', 'success']);
    expect(campaignImportedToast({ skipped: 1 })).toEqual([
      'Campaign imported. 1 entry could not be read and was left out.', 'warn',
    ]);
    expect(campaignImportedToast({ skipped: 3 })[0]).toContain('3 entries could not be read and were left out');
  });
});
