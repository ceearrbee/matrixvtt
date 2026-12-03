/**
 * Discovery hides rooms whose com.vtt.settings carries pending_setup.
 * Finishing setup must republish the event without the flag, and a
 * campaign that was set up before this fix gets the same repair once.
 */
import { describe, it, expect, vi } from 'vitest';
import { EVENT_TYPES } from '../utils/constants.js';
import { publishListedSettings, clearStalePendingSetup } from '../state/campaign-listing.js';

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

describe('clearStalePendingSetup', () => {
  it('republishes settings when the flag is set and setup data exists', async () => {
    const sm = makeState({ roomState: [flaggedEvent] });
    expect(await clearStalePendingSetup(sm)).toBe(true);
    const [, , content] = sm.sendStateEvent.mock.calls[0];
    expect(content.pending_setup).toBeUndefined();
    expect(content.gm_user_ids).toEqual([GM]);
  });

  it('does nothing when the stored event has no flag', async () => {
    const sm = makeState({
      roomState: [{ ...flaggedEvent, content: { name: 'Lost Mines', gm_user_ids: [GM] } }],
    });
    expect(await clearStalePendingSetup(sm)).toBe(false);
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('does nothing when setup data has not been created yet', async () => {
    const sm = makeState({
      settings: { name: '', system: 'generic', gm_user_ids: [] },
      roomState: [flaggedEvent],
    });
    expect(await clearStalePendingSetup(sm)).toBe(false);
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('does nothing for a player', async () => {
    const sm = makeState({ isGM: false, roomState: [flaggedEvent] });
    expect(await clearStalePendingSetup(sm)).toBe(false);
    expect(sm.widgetManager.getRoomState).not.toHaveBeenCalled();
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('ignores a settings event with a different state key', async () => {
    const sm = makeState({ roomState: [{ ...flaggedEvent, state_key: 'other' }] });
    expect(await clearStalePendingSetup(sm)).toBe(false);
  });
});
