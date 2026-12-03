/**
 * A new map does not reach players on its own. Saving one lands the GM
 * in a preview of it; "Show to players" is the explicit second step.
 * Runs against a real StateManager so the room map and the preview are
 * the ones the canvas follows.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';
import { FOG_MODES, FOG_START } from '../utils/ui-constants.js';

function makeState() {
  const widgetManager = {
    userId: '@gm:m', isWidgetStub: true, widgetApi: null,
    isGM: vi.fn(() => true), roomId: '!r:m', sendStateEvent: vi.fn(async () => ({})),
  };
  const state = new StateManager(widgetManager, new SubscriptionManager());
  state.settings = { gm_user_ids: ['@gm:m'] };
  state.powerLevels = { users: { '@gm:m': 50 } };
  return state;
}

const config = (name) => ({ name, width_cells: 10, height_cells: 10, cell_px: 40 });

describe('createMap', () => {
  let state;
  beforeEach(() => {
    state = makeState();
    state.previewMap(null);
  });

  it('shows the first map of a room to players, since there is nothing to hide it from', async () => {
    const first = await state.createMap(config('Inn'));
    expect(state.roomMapId).toBe(first);
    expect(state.previewMapId).toBeNull();
  });

  it('previews a later map and leaves players on the room map', async () => {
    const first = await state.createMap(config('Inn'));
    const second = await state.createMap(config('Cellar'));
    expect(state.roomMapId).toBe(first);
    expect(state.previewMapId).toBe(second);
    expect(state.activeMapId).toBe(second);
    expect(state.settings.active_map_id).toBe(first);
  });

  it('previews a duplicate too', async () => {
    const first = await state.createMap(config('Inn'));
    const copy = await state.duplicateMap(first);
    expect(state.previewMapId).toBe(copy);
    expect(state.roomMapId).toBe(first);
  });

  it('moves players only when the GM shows them the map', async () => {
    await state.createMap(config('Inn'));
    const second = await state.createMap(config('Cellar'));
    await state.switchMap(second);
    expect(state.roomMapId).toBe(second);
    expect(state.previewMapId).toBeNull();
  });

  it('keeps the grid offset of the map it duplicates', async () => {
    const first = await state.createMap({ ...config('Inn'), grid_offset_x: 12, grid_offset_y: 5 });
    const copy = await state.duplicateMap(first);
    expect(state.maps.get(copy)).toMatchObject({ grid_offset_x: 12, grid_offset_y: 5 });
  });
});

describe('createMap fog at start', () => {
  let state;
  beforeEach(() => { state = makeState(); state.previewMap(null); });

  it('covers the map by default', async () => {
    await state.createMap(config('Inn'));
    const id = state.roomMapId;
    expect(state.fog.mode).toBe(FOG_MODES.HIDDEN);
    expect(state.yjs.fogMap.has(id)).toBe(false);
  });

  it('writes the same state when asked for hidden', async () => {
    const id = await state.createMap(config('Inn'), { fogStart: FOG_START.HIDDEN });
    expect(state.yjs.fogMap.has(id)).toBe(false);
  });

  it('lifts the fog when asked for revealed', async () => {
    const id = await state.createMap(config('Inn'), { fogStart: FOG_START.REVEALED });
    expect(state.yjs.fogMap.get(id)).toEqual({ mode: FOG_MODES.VISIBLE });
  });

  it('sets the fog before anyone can see the map', async () => {
    await state.createMap(config('Inn'));
    const second = await state.createMap(config('Cellar'), { fogStart: FOG_START.REVEALED });
    expect(state.activeMapId).toBe(second);
    expect(state.fog.mode).toBe(FOG_MODES.VISIBLE);
  });
});
