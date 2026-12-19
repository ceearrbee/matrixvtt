import { describe, it, expect } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { exportCampaign, importCampaign, syncCampaignToMatrix } from '../state/campaign-sync.js';
import { KEYED_COLLECTIONS } from '../state/stateManager-yjs-bridges.js';

function makeSm() {
  const subs = new Map();
  const subscriptionManager = {
    subscribe(name, source, fn) {
      subs.get(name)?.();
      const unsub = source.subscribe?.(fn) ?? (() => {});
      subs.set(name, unsub);
      return { unsubscribe: unsub };
    },
    unsubscribe(name) { subs.get(name)?.(); subs.delete(name); },
    destroy() { for (const u of subs.values()) u(); subs.clear(); },
  };
  const sm = new StateManager({ isWidgetStub: true, getApi: () => null, userId: '@gm:s' }, subscriptionManager);
  sm.powerLevels = { users: { '@gm:s': 100 } };
  return sm;
}

const guide = (id) => ({
  id, name: 'Intro', pace: 'gm', disclosure: false,
  beats: [{ id: 'a', title: 'A', text: '', unlocks: [], checks: [], choices: [] }],
});

const clock = (id) => ({ id, name: 'Doom', segments: 6, filled: 0, gm_only: true });
const path = (id) => ({ id, map_id: 'm', from_pin_id: 'a', to_pin_id: 'b', gm_only: false });
const position = (id) => ({ id, beat_id: 'a', done: [], active: false });

// Collections whose entries are checked on import need entries that pass.
const CHECKED_ENTRY = { guides: guide, clocks: clock, paths: path, guideProgress: position };

describe('campaign import reaches the room', () => {
  it('export carries every keyed collection', () => {
    const blob = exportCampaign(makeSm());
    for (const field of KEYED_COLLECTIONS) expect(blob[field]).toEqual([]);
  });

  it('every keyed collection lands in Yjs and stale entries are removed', async () => {
    const sm = makeSm();
    sm.yjs.tokensMap.set('old-token', { id: 'old-token', name: 'Stale' });
    const blob = exportCampaign(sm);
    for (const field of KEYED_COLLECTIONS) {
      blob[field] = [CHECKED_ENTRY[field]?.(`${field}-1`) ?? { id: `${field}-1`, name: field }];
    }

    importCampaign(sm, blob);
    await syncCampaignToMatrix(sm);

    for (const field of KEYED_COLLECTIONS) {
      const ymap = sm.yjs[`${field}Map`];
      expect([...ymap.keys()], field).toEqual([`${field}-1`]);
    }
  }, 20000);

  it('exports and imports guides, clocks, paths and guide progress with the rest', async () => {
    const source = makeSm();
    source.yjs.guidesMap.set('g1', guide('g1'));
    source.yjs.guideProgressMap.set('g1', { beat_id: 'a', done: [], active: true });
    source.yjs.clocksMap.set('c1', { id: 'c1', name: 'Doom', segments: 6, filled: 2, gm_only: true });
    source.yjs.pathsMap.set('p1', { id: 'p1', map_id: 'm', from_pin_id: 'a', to_pin_id: 'b', gm_only: false });
    const blob = JSON.parse(JSON.stringify(exportCampaign(source)));

    const target = makeSm();
    importCampaign(target, blob);
    await syncCampaignToMatrix(target);
    expect(target.yjs.guidesMap.get('g1')).toMatchObject({ name: 'Intro' });
    expect(target.yjs.guideProgressMap.get('g1')).toMatchObject({ active: true });
    expect(target.yjs.clocksMap.get('c1')).toMatchObject({ filled: 2 });
    expect(target.yjs.pathsMap.get('p1')).toMatchObject({ from_pin_id: 'a' });
  }, 20000);

  it('keeps invalid entries out of the room and says how many it left out', async () => {
    const sm = makeSm();
    const blob = exportCampaign(sm);
    blob.guides = [guide('ok'), { ...guide('no-beats'), beats: [] }, { id: 'junk' }, null];
    blob.clocks = [clock('c-ok'), { ...clock('c-huge'), segments: 1e9 }, {}];
    blob.paths = [path('p-ok'), { ...path('p-loop'), to_pin_id: 'a' }];
    blob.guideProgress = [position('g-ok'), { id: 'g-bad', beat_id: 'a', active: true }];
    const result = importCampaign(sm, blob);
    await syncCampaignToMatrix(sm);
    expect([...sm.yjs.guidesMap.keys()]).toEqual(['ok']);
    expect([...sm.yjs.clocksMap.keys()]).toEqual(['c-ok']);
    expect([...sm.yjs.pathsMap.keys()]).toEqual(['p-ok']);
    expect([...sm.yjs.guideProgressMap.keys()]).toEqual(['g-ok']);
    expect(result.skipped).toBe(3 + 2 + 1 + 1);
  }, 20000);
});
