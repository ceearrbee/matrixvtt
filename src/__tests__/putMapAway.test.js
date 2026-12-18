/** "No map down" is a room state: a null active_map_id, which every client already reads as no map. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';
import { applySettings } from '../state/syncer-apply.js';

function makeState({ gm = true } = {}) {
  const widgetManager = { userId: '@me:m', isWidgetStub: true, roomId: '!r:m', sendStateEvent: vi.fn(async () => ({})) };
  const state = new StateManager(/** @type {any} */ (widgetManager), new SubscriptionManager());
  state.settings = { name: 'S', gm_user_ids: ['@me:m'] };
  state.powerLevels = { users: { '@me:m': gm ? 50 : 0 } };
  state.previewMap(null);
  return state;
}
const config = (name) => ({ name, width_cells: 10, height_cells: 10, cell_px: 40 });

describe('putting the map away', () => {
  let state;
  let inn;
  beforeEach(async () => {
    state = makeState();
    inn = await state.createMap(config('Inn'));
  });

  it('leaves the room without an active map, and keeps the map itself', async () => {
    await state.switchMap(null);
    expect(state.settings.active_map_id).toBeNull();
    expect(state.roomMapId).toBeNull();
    expect(state.map).toBeNull();
    expect(state.maps.has(inn)).toBe(true);
  });

  it('puts the same map down again', async () => {
    await state.switchMap(null);
    await state.switchMap(inn);
    expect(state.map.name).toBe('Inn');
  });

  it('still shows the first map when the active one is stale', () => {
    state.activeMapId = 'gone';
    expect(state.map.name).toBe('Inn');
  });

  it('previews a map made while none is down, so players do not see it yet', async () => {
    await state.switchMap(null);
    const cellar = await state.createMap(config('Cellar'));
    expect(state.previewMapId).toBe(cellar);
    expect(state.roomMapId).toBeNull();
    expect(state.settings.active_map_id).toBeNull();
  });

  it('ends a fight that does not follow the map', async () => {
    state.settings = { ...state.settings, combat_follows_map: false };
    state.yjs.initiativeMap.set('', { active: true, round: 2, current_index: 0, order: [{ token_id: 't', name: 'Rat', initiative: 3 }] });
    expect(state.initiative.active).toBe(true);
    await state.switchMap(null);
    expect(state.initiative.active).toBe(false);
  });

  it('reaches a player as no map', () => {
    const player = makeState({ gm: false });
    player.maps.set(inn, { id: inn, ...config('Inn') });
    player.activeMapId = inn;
    applySettings(player, { name: 'S', active_map_id: null });
    expect(player.activeMapId).toBeNull();
    expect(player.map).toBeNull();
  });

  it('is refused for a player', async () => {
    const player = makeState({ gm: false });
    await expect(player.switchMap(null)).rejects.toThrow();
  });
});
