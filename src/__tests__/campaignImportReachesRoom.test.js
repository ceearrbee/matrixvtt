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

describe('campaign import reaches the room', () => {
  it('export carries every keyed collection', () => {
    const blob = exportCampaign(makeSm());
    for (const field of KEYED_COLLECTIONS) expect(blob[field]).toEqual([]);
  });

  it('every keyed collection lands in Yjs and stale entries are removed', async () => {
    const sm = makeSm();
    sm.yjs.tokensMap.set('old-token', { id: 'old-token', name: 'Stale' });
    const blob = exportCampaign(sm);
    for (const field of KEYED_COLLECTIONS) blob[field] = [{ id: `${field}-1`, name: field }];

    importCampaign(sm, blob);
    await syncCampaignToMatrix(sm);

    for (const field of KEYED_COLLECTIONS) {
      const ymap = sm.yjs[`${field}Map`];
      expect([...ymap.keys()], field).toEqual([`${field}-1`]);
    }
  }, 20000);
});
