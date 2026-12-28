/**
 * Discovery hides rooms whose com.vtt.settings carries pending_setup.
 * Finishing setup must republish the event without the flag, and a
 * campaign that was set up before this fix gets the same repair once.
 * An import or a settings change must also reach the listed name and system.
 */
import { describe, it, expect, vi } from 'vitest';
import { EVENT_TYPES } from '../utils/constants.js';
import { publishListedSettings, refreshListing } from '../state/campaign-listing.js';
import { importCampaign, syncCampaignToMatrix } from '../state/campaign-sync.js';
import { getGameSystemPresets } from '../state/rulesets.js';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';
import { createSettingsOps } from '../ui/capabilities/settings-ops.js';
import { applyRulesetConfig } from '../ui/ruleset-io.js';

const GM = '@gm:hs';

function makeState({ settings, isGM = true, roomState = [] } = {}) {
  return /** @type {any} */ ({
    settings: settings ?? {
      name: 'Lost Mines',
      system: 'dnd5e',
      gm_user_ids: [GM],
      systemConfig: { big: true },
      _system_missing: 'x',
      pending_setup: true,
    },
    isGM: () => isGM,
    sendStateEvent: vi.fn().mockResolvedValue(undefined),
    widgetManager: { getRoomState: vi.fn().mockResolvedValue(roomState) },
  });
}

const flaggedEvent = {
  type: EVENT_TYPES.SETTINGS,
  state_key: '',
  content: { name: 'Lost Mines', system: 'dnd5e', pending_setup: true },
};

describe('publishListedSettings', () => {
  it('publishes only name, system and gm_user_ids, so private settings stay in Yjs', async () => {
    const sm = makeState({
      settings: {
        name: 'Lost Mines',
        system: 'dnd5e',
        gm_user_ids: [GM],
        grid_px: 40,
        active_map_id: 'm1',
        pending_setup: true,
        gm_secret_notes: 'the duke is the lich',
        performance: { enable_chat_announcements: false },
        players_can_draw: false,
      },
    });
    await publishListedSettings(sm);
    expect(sm.sendStateEvent).toHaveBeenCalledWith(EVENT_TYPES.SETTINGS, '', {
      name: 'Lost Mines',
      system: 'dnd5e',
      gm_user_ids: [GM],
    });
  });

  it('writes com.vtt.settings without pending_setup, systemConfig or _system_missing', async () => {
    const sm = makeState();
    await publishListedSettings(sm);
    expect(sm.sendStateEvent).toHaveBeenCalledWith(EVENT_TYPES.SETTINGS, '', {
      name: 'Lost Mines',
      system: 'dnd5e',
      gm_user_ids: [GM],
    });
  });
});

describe('refreshListing', () => {
  it('republishes settings when the flag is set and setup data exists', async () => {
    const sm = makeState({ roomState: [flaggedEvent] });
    expect(await refreshListing(sm)).toBe(true);
    const [, , content] = sm.sendStateEvent.mock.calls[0];
    expect(content.pending_setup).toBeUndefined();
    expect(content.gm_user_ids).toEqual([GM]);
  });

  it('does nothing when the stored event has no flag', async () => {
    const sm = makeState({
      roomState: [{ ...flaggedEvent, content: { name: 'Lost Mines', system: 'dnd5e', gm_user_ids: [GM] } }],
    });
    expect(await refreshListing(sm)).toBe(false);
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('does nothing when setup data has not been created yet', async () => {
    const sm = makeState({
      settings: { name: '', system: 'generic', gm_user_ids: [] },
      roomState: [flaggedEvent],
    });
    expect(await refreshListing(sm)).toBe(false);
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('does nothing for a player', async () => {
    const sm = makeState({ isGM: false, roomState: [flaggedEvent] });
    expect(await refreshListing(sm)).toBe(false);
    expect(sm.widgetManager.getRoomState).not.toHaveBeenCalled();
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('republishes when the listed system or name is out of date', async () => {
    const sm = makeState({
      settings: { name: 'Fate night', system: 'fate', gm_user_ids: [GM] },
      roomState: [{ ...flaggedEvent, content: { name: 'Fate night', system: 'dnd5e', gm_user_ids: [GM] } }],
    });
    expect(await refreshListing(sm)).toBe(true);
    expect(sm.sendStateEvent.mock.calls[0][2]).toMatchObject({ name: 'Fate night', system: 'fate' });
  });

  it('ignores a settings event with a different state key', async () => {
    const sm = makeState({ roomState: [{ ...flaggedEvent, state_key: 'other' }] });
    expect(await refreshListing(sm)).toBe(false);
  });
});

describe('changes that must reach the listing', () => {
  const listed = { ...flaggedEvent, content: { name: 'Lost Mines', system: 'dnd5e', gm_user_ids: [GM] } };
  function makeUi() {
    const state = makeState({ settings: listed.content, roomState: [listed] });
    state.updateSettings = vi.fn(async (next) => { state.settings = next; });
    return { state, _toast: vi.fn(), _syncDisplayName: vi.fn() };
  }
  const sentSystem = (ui) => ui.state.sendStateEvent.mock.calls[0]?.[2].system;

  it('saving settings', async () => {
    const ui = makeUi();
    await createSettingsOps(ui).saveSettings({ settings: { system: 'fate' } });
    expect(sentSystem(ui)).toBe('fate');
  });

  it('applying a ruleset', async () => {
    const ui = makeUi();
    await applyRulesetConfig(ui, 'fate', getGameSystemPresets().fate);
    expect(sentSystem(ui)).toBe('fate');
  });

  it('importing a campaign', async () => {
    const sm = new StateManager({
      isWidgetStub: true, getApi: () => null, userId: GM, getRoomState: async () => [listed],
    }, new SubscriptionManager());
    sm.powerLevels = { users: { [GM]: 100 } };
    sm.sendStateEvent = vi.fn().mockResolvedValue(undefined);
    importCampaign(sm, { settings: { name: 'Fate night', system: 'fate', gm_user_ids: [GM] } });
    await syncCampaignToMatrix(sm);
    expect(sm.sendStateEvent).toHaveBeenCalledWith(EVENT_TYPES.SETTINGS, '', {
      name: 'Fate night', system: 'fate', gm_user_ids: [GM],
    });
  });
});
