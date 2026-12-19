/**
 * Paths: schema, GM-gated writers, and the cascades that keep no path
 * pointing at a pin that is gone.
 */
import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { shouldDropForVisibility } from '../state/stateManager-yjs-bridges.js';
import { validatePath } from '../utils/schemas/content.js';
import { validateStateEvent } from '../utils/schemas.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

const ME = '@me:s';

function mkSM({ gm = true } = {}) {
  const widgetManager = { sendStateEvent: vi.fn(), userId: ME, isWidgetStub: true, roomId: '!r:s' };
  const sm = new StateManager(widgetManager, null);
  if (gm) sm.powerLevels = { users: { [ME]: 50 } };
  sm.activeMapId = 'map-a';
  return sm;
}

const pin = (id, map_id = 'map-a') => ({ id, map_id, col: 1, row: 1, label: id, gm_only: false });
const path = (over = {}) => ({
  id: 'path-1', map_id: 'map-a', from_pin_id: 'p1', to_pin_id: 'p2', gm_only: false, ...over,
});

function seed(sm, pins = ['p1', 'p2']) {
  for (const id of pins) {
    sm.yjs.pinsMap.set(id, pin(id));
    sm.pins.set(id, pin(id));
  }
}

describe('validatePath', () => {
  it('accepts a path with label and cost', () => {
    expect(validatePath(path({ label: 'Old road', cost: '2 days' }))).toBe(true);
  });

  it.each([
    ['missing map_id', { map_id: '' }],
    ['missing from pin', { from_pin_id: '' }],
    ['missing to pin', { to_pin_id: undefined }],
    ['a loop', { to_pin_id: 'p1' }],
    ['non-boolean gm_only', { gm_only: 1 }],
    ['non-string label', { label: 4 }],
    ['non-string cost', { cost: 4 }],
    ['label over 200 characters', { label: 'x'.repeat(201) }],
    ['cost over 200 characters', { cost: 'x'.repeat(201) }],
  ])('rejects %s', (_label, over) => {
    expect(() => validatePath(path(over))).toThrow(VTTError);
  });

  it('is wired into validateStateEvent', () => {
    expect(() => validateStateEvent(EVENT_TYPES.PATH, path({ map_id: '' }))).toThrow(VTTError);
  });
});

describe('path writers', () => {
  it('addPath stores a path between two pins on the map', async () => {
    const sm = mkSM();
    seed(sm);
    await sm.addPath(path({ label: 'Road' }));
    expect(sm.yjs.pathsMap.get('path-1').label).toBe('Road');
  });

  it('addPath rejects a player and writes nothing', async () => {
    const sm = mkSM({ gm: false });
    seed(sm);
    await expect(sm.addPath(path())).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    expect(sm.yjs.pathsMap.size).toBe(0);
  });

  it('addPath rejects a pin that does not exist', async () => {
    const sm = mkSM();
    seed(sm, ['p1']);
    await expect(sm.addPath(path())).rejects.toThrow(/pin/i);
    expect(sm.yjs.pathsMap.size).toBe(0);
  });

  it('addPath rejects pins on different maps', async () => {
    const sm = mkSM();
    seed(sm, ['p1']);
    sm.yjs.pinsMap.set('p2', pin('p2', 'map-b'));
    await expect(sm.addPath(path())).rejects.toThrow(/same map/i);
  });

  it('removePath deletes it and rejects a player', async () => {
    const sm = mkSM();
    seed(sm);
    await sm.addPath(path());
    sm.powerLevels = { users: {} };
    await expect(sm.removePath('path-1')).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    sm.powerLevels = { users: { [ME]: 50 } };
    await sm.removePath('path-1');
    expect(sm.yjs.pathsMap.has('path-1')).toBe(false);
  });
});

describe('cascades', () => {
  it('removePin removes every path that ends at that pin in one transaction', async () => {
    const sm = mkSM();
    seed(sm, ['p1', 'p2', 'p3']);
    await sm.addPath(path({ id: 'path-1', from_pin_id: 'p1', to_pin_id: 'p2' }));
    await sm.addPath(path({ id: 'path-2', from_pin_id: 'p3', to_pin_id: 'p1' }));
    await sm.addPath(path({ id: 'path-3', from_pin_id: 'p2', to_pin_id: 'p3' }));
    let updates = 0;
    sm.yjs.doc.on('update', () => { updates += 1; });
    await sm.removePin('p1');
    expect(sm.yjs.pinsMap.has('p1')).toBe(false);
    expect([...sm.yjs.pathsMap.keys()]).toEqual(['path-3']);
    expect(updates).toBe(1);
  });

  it('deleteMap removes the paths drawn on that map', async () => {
    const sm = mkSM();
    sm.maps.set('map-a', { id: 'map-a', name: 'A' });
    sm.maps.set('map-b', { id: 'map-b', name: 'B' });
    sm.yjs.mapsMap.set('map-a', { name: 'A' });
    sm.yjs.mapsMap.set('map-b', { name: 'B' });
    seed(sm);
    await sm.addPath(path());
    await sm.deleteMap('map-a');
    expect(sm.yjs.pathsMap.size).toBe(0);
  });
});

describe('GM-only paths are not mirrored to players', () => {
  const player = { powerLevels: { users: {} }, widgetManager: { userId: ME } };
  const gm = { powerLevels: { users: { [ME]: 50 } }, widgetManager: { userId: ME } };

  it('drops a gm_only path for a player only', () => {
    expect(shouldDropForVisibility(player, 'paths', path({ gm_only: true }))).toBe(true);
    expect(shouldDropForVisibility(player, 'paths', path({ gm_only: false }))).toBe(false);
    expect(shouldDropForVisibility(gm, 'paths', path({ gm_only: true }))).toBe(false);
  });
});
