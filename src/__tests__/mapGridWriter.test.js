/**
 * Applying a calibration is one write: the map and everything placed on
 * it move together, and it stays out of the undo history so an undo
 * cannot pull the entities back off a grid that has already moved.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';
import { calibrationPlan } from '../map/grid-calibration.js';
import { readFog, writeFog } from '../state/fog-store.js';

function makeState(isGm = true) {
  const widgetManager = {
    userId: '@gm:m', isWidgetStub: true, widgetApi: null,
    isGM: vi.fn(() => isGm), roomId: '!r:m', sendStateEvent: vi.fn(async () => ({})),
  };
  const state = new StateManager(widgetManager, new SubscriptionManager());
  state.settings = { gm_user_ids: isGm ? ['@gm:m'] : [] };
  state.powerLevels = { users: isGm ? { '@gm:m': 50 } : {} };
  return state;
}

const MAP = { name: 'Cave', width_cells: 20, height_cells: 15, cell_px: 100 };
const plan = calibrationPlan(MAP, { x1: 112, y1: 83, x2: 162, y2: 133 });

async function seed(state) {
  const id = await state.createMap(MAP);
  const y = state.yjs;
  y.wallsMap.set('w1', { id: 'w1', map_id: id, p1: { x: 100, y: 200 }, p2: { x: 300, y: 200 } });
  y.wallsMap.set('w-other', { id: 'w-other', map_id: 'elsewhere', p1: { x: 100, y: 200 }, p2: { x: 300, y: 200 } });
  y.lightsMap.set('l1', { id: 'l1', map_id: id, x: 300, y: 300, radius_px: 300 });
  y.pinsMap.set('p1', { id: 'p1', map_id: id, col: 1, row: 1 });
  y.tokensMap.set('t1', { id: 't1', map_id: id, col: 3, row: 2, size: 1 });
  y.templatesMap.set('tp1', { id: 'tp1', map_id: id, origin: { col: 4, row: 3 }, shape: 'circle', radius: 2 });
  y.drawingsArray.push([{ id: 'd1', map_id: id, type: 'rect', x: 100, y: 100, w: 50, h: 60 }]);
  y.drawingsArray.push([{ id: 'd2', map_id: 'elsewhere', type: 'circle', x: 100, y: 100, r: 40 }]);
  writeFog(y, id, { mode: 'hidden', revealed: ['0,0'] });
  y.undoManager.clear();
  return id;
}

describe('calibrateMapGrid', () => {
  let state;
  let id;
  beforeEach(async () => { state = makeState(); id = await seed(state); });

  it('saves the new grid on the map', async () => {
    await state.calibrateMapGrid(id, plan.patch);
    expect(state.maps.get(id)).toMatchObject({ name: 'Cave', ...plan.patch });
  });

  it('moves the walls, lights, pins, tokens, templates, drawings and fog of that map', async () => {
    await state.calibrateMapGrid(id, plan.patch);
    const y = state.yjs;
    expect(y.wallsMap.get('w1').p1).toEqual({ x: 88, y: 167 });
    expect(y.lightsMap.get('l1')).toMatchObject({ x: 288, y: 267 });
    expect(y.pinsMap.get('p1')).toMatchObject({ col: 2, row: 2 });
    expect(y.tokensMap.get('t1')).toMatchObject({ col: 6, row: 4 });
    expect(y.templatesMap.get('tp1')).toMatchObject({ origin: { col: 8, row: 5 }, radius: 4 });
    expect(y.drawingsArray.toArray()[0]).toMatchObject({ x: 88, y: 67 });
    expect(readFog(y).get(id).revealed.sort()).toEqual(['0,0', '1,0']);
    expect(readFog(y).get(id).mode).toBe('hidden');
  });

  it('leaves other maps alone', async () => {
    await state.calibrateMapGrid(id, plan.patch);
    expect(state.yjs.wallsMap.get('w-other').p1).toEqual({ x: 100, y: 200 });
    expect(state.yjs.drawingsArray.toArray()[1]).toMatchObject({ x: 100, y: 100 });
  });

  it('writes in one transaction, so peers see the map and its contents move together', async () => {
    const updates = vi.fn();
    state.yjs.doc.on('update', updates);
    await state.calibrateMapGrid(id, plan.patch);
    expect(updates).toHaveBeenCalledTimes(1);
  });

  it('stays out of the undo history', async () => {
    await state.calibrateMapGrid(id, plan.patch);
    expect(state.yjs.undo()).toBe(false);
    expect(state.yjs.wallsMap.get('w1').p1).toEqual({ x: 88, y: 167 });
  });

  it('is for the GM only', async () => {
    const player = makeState(false);
    await expect(player.calibrateMapGrid('m1', plan.patch)).rejects.toThrow(/Only the GM/);
  });
});
