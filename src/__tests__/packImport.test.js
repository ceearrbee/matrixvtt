/** Pack import: parse the file, plan which entries may be added, write them without replacing the room. */
import { describe, it, expect } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { readPack, planPackImport, packSummary, PACK_MAX_PER_COLLECTION } from '../state/pack-import.js';

const map = (id = 'map-9') => ({ id, name: 'Keep', width_cells: 20, height_cells: 20, cell_px: 40, grid_offset_x: 0, grid_offset_y: 0 });
const pin = (id, map_id = 'map-9') => ({ id, map_id, col: 1, row: 1, label: id });
const path = (id, from, to, map_id = 'map-9') => ({ id, map_id, from_pin_id: from, to_pin_id: to, gm_only: false });
const clock = (id = 'clock-9') => ({ id, name: 'Doom', segments: 6, filled: 0, gm_only: true });
const guide = (id = 'guide-9') => ({
  id, name: 'Intro', pace: 'gm', disclosure: false,
  beats: [{ id: 'a', title: 'A', text: '', unlocks: [], checks: [], choices: [] }],
});
const handout = (id = 'handout-9') => ({ id, title: 'Letter', text: 'Dear' });
const table = (id = 'table-9') => ({ id, name: 'Loot', entries: [{ weight: 1, text: 'Gold' }] });
const npc = (id = 'npc-9') => ({ id, name: 'Guard', type: 'npc' });

const emptyRoom = (over = {}) => ({
  maps: new Map(), pins: new Map(), paths: new Map(), handouts: new Map(),
  npcs: new Map(), tables: new Map(), clocks: new Map(), guides: new Map(), settings: {}, ...over,
});
const plan = (pack, room = emptyRoom()) => planPackImport({ vtt_export_type: 'pack', ...pack }, room);

describe('readPack', () => {
  it('reads a pack file', () => {
    expect(readPack('{"vtt_export_type":"pack","guides":[]}').pack).toEqual({ vtt_export_type: 'pack', guides: [] });
  });

  it('refuses text that is not JSON', () => {
    expect(readPack('{ nope').problem).toMatch(/could not be read/);
  });

  it('refuses a campaign export and any other file', () => {
    expect(readPack('{"vtt_export_type":"campaign"}').problem).toMatch(/not a pack/);
    expect(readPack('[]').problem).toMatch(/not a pack/);
    expect(readPack('null').problem).toMatch(/not a pack/);
  });
});

describe('planPackImport', () => {
  it('takes a valid entry of every kind', () => {
    const result = plan({
      maps: [map()], pins: [pin('pin-1'), pin('pin-2')], paths: [path('path-1', 'pin-1', 'pin-2')],
      handouts: [handout()], npcs: [npc()], tables: [table()], clocks: [clock()], guides: [guide()],
    });
    expect(result.added).toBe(9);
    expect(result.skipped).toBe(0);
    expect(Object.fromEntries(Object.entries(result.entries).map(([k, v]) => [k, v.length]))).toEqual({
      maps: 1, pins: 2, paths: 1, handouts: 1, npcs: 1, tables: 1, clocks: 1, guides: 1,
    });
  });

  it('skips and counts entries the existing validators refuse', () => {
    const result = plan({
      guides: [guide('g-ok'), { ...guide('g-bad'), beats: [] }],
      clocks: [clock('c-ok'), { ...clock('c-bad'), segments: 99 }],
      handouts: [{ id: 'h-bad', text: 'no title' }],
      maps: [{ ...map('m-bad'), cell_px: 1 }],
    });
    expect(result.entries.guides.map((g) => g.id)).toEqual(['g-ok']);
    expect(result.entries.clocks.map((c) => c.id)).toEqual(['c-ok']);
    expect(result.entries.handouts).toEqual([]);
    expect(result.entries.maps).toEqual([]);
    expect(result.skipped).toBe(4);
  });

  it('skips an entry without an id, and anything that is not an object', () => {
    const { id: _id, ...noId } = clock();
    const result = plan({ clocks: [noId, null, 'x', clock('ok')] });
    expect(result.entries.clocks.map((c) => c.id)).toEqual(['ok']);
    expect(result.skipped).toBe(3);
  });

  it('skips an entry whose id is already in the room, and a repeat inside the pack', () => {
    const room = emptyRoom({ guides: new Map([['guide-9', guide()]]) });
    const result = plan({ guides: [guide(), guide('guide-10'), guide('guide-10')] }, room);
    expect(result.entries.guides.map((g) => g.id)).toEqual(['guide-10']);
    expect(result.skipped).toBe(2);
  });

  it('skips a pin whose map is neither in the room nor in the pack', () => {
    const room = emptyRoom({ maps: new Map([['map-1', map('map-1')]]) });
    const result = plan({ pins: [pin('p1', 'map-1'), pin('p2', 'map-9'), pin('p3', 'nowhere')], maps: [map()] }, room);
    expect(result.entries.pins.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(result.skipped).toBe(1);
  });

  it('skips a path unless both pins exist on its map, in the room or the pack', () => {
    const room = emptyRoom({
      maps: new Map([['map-1', map('map-1')]]),
      pins: new Map([['room-pin', pin('room-pin', 'map-1')]]),
    });
    const result = plan({
      maps: [map()],
      pins: [pin('a'), pin('b'), pin('c', 'map-1')],
      paths: [
        path('ok', 'a', 'b'),
        path('to-room', 'c', 'room-pin', 'map-1'),
        path('missing', 'a', 'gone'),
        path('other-map', 'a', 'c'),
      ],
    }, room);
    expect(result.entries.paths.map((p) => p.id)).toEqual(['ok', 'to-room']);
    expect(result.skipped).toBe(2);
  });

  it('takes the first PACK_MAX_PER_COLLECTION entries of a kind and counts the rest as skipped', () => {
    const clocks = Array.from({ length: PACK_MAX_PER_COLLECTION + 3 }, (_, i) => clock(`c-${i}`));
    const result = plan({ clocks });
    expect(result.entries.clocks).toHaveLength(PACK_MAX_PER_COLLECTION);
    expect(result.skipped).toBe(3);
  });

  it('counts a kind that is not a list as one skipped entry, and ignores unknown kinds', () => {
    const result = plan({ guides: 'oops', tokens: [{ id: 't' }] });
    expect(result.added).toBe(0);
    expect(result.skipped).toBe(1);
  });
});

describe('packSummary', () => {
  it('names what was added and how many were skipped', () => {
    const text = packSummary(plan({ guides: [guide(), guide('g2')], clocks: [clock(), { ...clock('bad'), segments: 1 }] }));
    expect(text).toBe('Pack added 1 clock and 2 guides. Skipped 1 that were invalid or already in this room.');
  });

  it('says so when nothing was added', () => {
    expect(packSummary(plan({ guides: [{ id: 'x' }] }))).toBe('Pack added nothing. Skipped 1 that were invalid or already in this room.');
    expect(packSummary(plan({}))).toBe('Pack added nothing.');
  });
});

function makeSm(userId = '@gm:s') {
  const subscriptionManager = { subscribe: () => ({ unsubscribe() {} }), unsubscribe() {}, destroy() {} };
  const sm = new StateManager({ isWidgetStub: true, getApi: () => null, userId }, subscriptionManager);
  sm.powerLevels = { users: { '@gm:s': 100 } };
  return sm;
}

const roomOf = (sm) => ({
  maps: sm.yjs.mapsMap, pins: sm.yjs.pinsMap, paths: sm.yjs.pathsMap, handouts: sm.yjs.handoutsMap,
  npcs: sm.yjs.npcsMap, tables: sm.yjs.tablesMap, clocks: sm.yjs.clocksMap, guides: sm.yjs.guidesMap, settings: {},
});

describe('StateManager.importPack', () => {
  it('adds the planned entries and keeps what the room already holds', async () => {
    const sm = makeSm();
    sm.yjs.tokensMap.set('tok-1', { id: 'tok-1', name: 'Kept' });
    sm.yjs.guidesMap.set('guide-1', guide('guide-1'));
    await sm.importPack(plan({ guides: [guide()], clocks: [clock()], handouts: [handout()] }, roomOf(sm)));
    expect([...sm.yjs.guidesMap.keys()].sort()).toEqual(['guide-1', 'guide-9']);
    expect(sm.yjs.clocksMap.get('clock-9')).toMatchObject({ name: 'Doom' });
    expect(sm.yjs.handoutsMap.get('handout-9')).toMatchObject({ title: 'Letter' });
    expect(sm.yjs.tokensMap.get('tok-1')).toMatchObject({ name: 'Kept' });
  });

  it('adds nothing the second time, since every id is then in the room', async () => {
    const sm = makeSm();
    const pack = { guides: [guide()], clocks: [clock()] };
    await sm.importPack(plan(pack, roomOf(sm)));
    const again = plan(pack, roomOf(sm));
    expect(again.added).toBe(0);
    expect(again.skipped).toBe(2);
  });

  it('lets only the GM import', async () => {
    const sm = makeSm('@player:s');
    await expect(sm.importPack(plan({ guides: [guide()] }, roomOf(sm)))).rejects.toThrow(/Only the GM/);
    expect(sm.yjs.guidesMap.size).toBe(0);
  });
});
