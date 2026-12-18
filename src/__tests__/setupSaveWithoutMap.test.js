/** A campaign that opens with its map put away still saves; a campaign with no map at all stops with that reason. */
import { describe, it, expect, vi } from 'vitest';
import { saveInitialState } from '../ui/setup-persistence.js';

function makeUi({ map, activeMapId }) {
  return /** @type {any} */ ({
    _toast: vi.fn(),
    _log: vi.fn(),
    widgetManager: { setRoomPowerLevels: vi.fn().mockResolvedValue(undefined) },
    state: {
      map, activeMapId,
      fog: { mode: 'hidden', revealed: [] },
      initiative: { active: false, order: [] },
      settings: { name: 'Camp', gm_user_ids: ['@gm:hs'] },
      updateSettings: vi.fn().mockResolvedValue(undefined),
      updateMap: vi.fn().mockResolvedValue(undefined),
      updateFog: vi.fn().mockResolvedValue(undefined),
      updateInitiative: vi.fn().mockResolvedValue(undefined),
      clearDrawings: vi.fn().mockResolvedValue(undefined),
    },
  });
}

describe('saveInitialState', () => {
  it('saves when the map is off the table by design', async () => {
    const ui = makeUi({ map: null, activeMapId: null });
    await saveInitialState(ui);
    expect(ui.widgetManager.setRoomPowerLevels).toHaveBeenCalledWith(['@gm:hs']);
    expect(ui.state.updateSettings).toHaveBeenCalled();
    expect(ui.state.updateInitiative).toHaveBeenCalled();
    expect(ui.state.updateMap).not.toHaveBeenCalled();
    expect(ui._toast).not.toHaveBeenCalled();
  });

  it('saves the map when it is on the table', async () => {
    const map = { id: 'm1', name: 'Empty Map' };
    const ui = makeUi({ map, activeMapId: 'm1' });
    await saveInitialState(ui);
    expect(ui.state.updateMap).toHaveBeenCalledWith('m1', map);
  });

  it('stops and says the map is missing when an active map has no record', async () => {
    const ui = makeUi({ map: null, activeMapId: 'm1' });
    await expect(saveInitialState(ui)).rejects.toThrow(/map is missing/i);
    expect(ui.state.updateSettings).not.toHaveBeenCalled();
    expect(ui.widgetManager.setRoomPowerLevels).not.toHaveBeenCalled();
  });
});
