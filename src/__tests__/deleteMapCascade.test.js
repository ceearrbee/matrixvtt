import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

const ME = '@me:s';

function mkGM() {
  const widgetManager = {
    sendStateEvent: vi.fn(async () => 'evt-1'),
    userId: ME,
    isWidgetStub: true,
    roomId: '!r:s',
  };
  const sm = new StateManager(widgetManager, null);
  sm.settings = { name: 'S', system: 'generic', grid_px: 40 };
  sm.activeMapId = 'm-2';
  sm.powerLevels = { users: { [ME]: 50 } };
  return sm;
}

function seed(sm) {
  const y = sm.yjs;
  for (const id of ['m-1', 'm-2']) sm.maps.set(id, { id });
  y.mapsMap.set('m-1', { name: 'Cave' });
  y.mapsMap.set('m-2', { name: 'Town' });
  for (const [ymap, prefix] of [
    [y.tokensMap, 't'], [y.wallsMap, 'w'], [y.lightsMap, 'l'],
    [y.pinsMap, 'p'], [y.templatesMap, 'tp'],
  ]) {
    ymap.set(`${prefix}-1`, { id: `${prefix}-1`, map_id: 'm-1' });
    ymap.set(`${prefix}-2`, { id: `${prefix}-2`, map_id: 'm-2' });
  }
  y.fogMap.set('m-1', { revealed: ['0,0'] });
  y.fogMap.set('m-2', { revealed: ['1,1'] });
}

describe('deleteMap', () => {
  it('removes the map drawings and cannot be undone', async () => {
    const sm = mkGM();
    seed(sm);
    const y = sm.yjs;
    y.drawingsArray.push([{ id: 'd-1', map_id: 'm-1' }, { id: 'd-2', map_id: 'm-2' }]);
    y.undoManager.clear();

    await sm.deleteMap('m-1');

    expect(y.drawingsArray.toArray().map((d) => d.id)).toEqual(['d-2']);
    expect(y.undo()).toBe(false);
    expect(y.mapsMap.has('m-1')).toBe(false);
  });

  it('removes everything placed on the map in one transaction', async () => {
    const sm = mkGM();
    seed(sm);
    const y = sm.yjs;
    const transactions = vi.fn();
    y.doc.on('afterTransaction', transactions);

    await sm.deleteMap('m-1');

    expect(transactions).toHaveBeenCalledTimes(1);
    expect(y.mapsMap.has('m-1')).toBe(false);
    for (const ymap of [y.tokensMap, y.wallsMap, y.lightsMap, y.pinsMap, y.templatesMap]) {
      expect([...ymap.values()].map((v) => v.map_id)).toEqual(['m-2']);
    }
    expect(y.fogMap.has('m-1')).toBe(false);
    expect(y.fogMap.has('m-2')).toBe(true);
  });

  it('switches to a remaining map when the active map is deleted', async () => {
    const sm = mkGM();
    seed(sm);
    sm.activeMapId = 'm-1';
    const switched = vi.spyOn(sm.yjs.settingsMap, 'set');
    await sm.deleteMap('m-1');
    expect(switched).toHaveBeenCalled();
    expect(switched.mock.calls.at(-1)[1].active_map_id).toBe('m-2');
  });

  it('refuses to delete the last map with a plain message', async () => {
    const sm = mkGM();
    sm.maps.set('m-1', { id: 'm-1' });
    sm.yjs.mapsMap.set('m-1', { name: 'Cave' });
    let caught;
    try { await sm.deleteMap('m-1'); } catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(VTTError);
    expect(caught.type).toBe(ErrorType.VALIDATION);
    expect(caught.message).toMatch(/last map/i);
    expect(sm.yjs.mapsMap.has('m-1')).toBe(true);
  });
});
