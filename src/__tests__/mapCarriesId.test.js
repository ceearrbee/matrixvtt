/**
 * Code compares `state.map.id` with a token's map_id or a ping's map_id.
 * The stored map config has no id, and a duplicate copied the source's,
 * so every map after the first failed those comparisons.
 */
import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';

function makeState() {
  const widgetManager = {
    userId: '@gm:m', isWidgetStub: true, widgetApi: null,
    isGM: vi.fn(() => true), roomId: '!r:m', sendStateEvent: vi.fn(async () => ({})),
  };
  const state = new StateManager(widgetManager, new SubscriptionManager());
  state.settings = { gm_user_ids: ['@gm:m'] };
  state.powerLevels = { users: { '@gm:m': 50 } };
  state.previewMap(null);
  return state;
}

const config = (name) => ({ name, width_cells: 10, height_cells: 10, cell_px: 40 });

describe('map id', () => {
  it('is the collection key for a created map', async () => {
    const state = makeState();
    await state.createMap(config('Inn'));
    const second = await state.createMap(config('Cellar'));
    expect(state.maps.get(second).id).toBe(second);
  });

  it('is its own on a duplicate, not the source id', async () => {
    const state = makeState();
    const first = await state.createMap(config('Inn'));
    const copy = await state.duplicateMap(first);
    expect(state.maps.get(copy).id).toBe(copy);
    expect(state.maps.get(first).id).toBe(first);
  });

  it('is filled in for a map stored without one', () => {
    const state = makeState();
    state.yjs.mapsMap.set('old', config('Old'));
    expect(state.maps.get('old').id).toBe('old');
  });

  it('lets state.map.id match the id the renderer is showing', async () => {
    const state = makeState();
    await state.createMap(config('Inn'));
    const second = await state.createMap(config('Cellar'));
    expect(state.activeMapId).toBe(second);
    expect(state.map.id).toBe(second);
  });
});
