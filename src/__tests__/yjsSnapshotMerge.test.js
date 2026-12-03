import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as Y from 'yjs';
import { YjsManager } from '../state/YjsManager.js';
import { loadInitialState } from '../state/syncer.js';

let mgr;
beforeEach(() => { mgr = new YjsManager('!r:hs'); });
afterEach(() => { mgr.destroy(); });

function snapshotOf(doc) {
  return Y.encodeStateAsUpdate(doc);
}

describe('YjsManager.loadSnapshot merges into the live doc', () => {
  it('keeps edits that arrived after the snapshot was taken', () => {
    mgr.tokensMap.set('old', { id: 'old' });
    const snapshot = snapshotOf(mgr.doc);
    mgr.tokensMap.set('new', { id: 'new' });

    mgr.loadSnapshot(snapshot, 1000);

    expect(mgr.tokensMap.get('old')).toEqual({ id: 'old' });
    expect(mgr.tokensMap.get('new')).toEqual({ id: 'new' });
  });

  it('skips a snapshot whose marker it already has', () => {
    const peer = new Y.Doc();
    peer.getMap('tokens').set('t1', { id: 't1' });
    mgr.loadSnapshot(snapshotOf(peer), 1000);
    peer.getMap('tokens').set('t2', { id: 't2' });

    expect(mgr.loadSnapshot(snapshotOf(peer), 1000)).toBe(false);
    expect(mgr.tokensMap.get('t2')).toBeUndefined();
  });

  it('does not rebroadcast snapshot contents to the room', () => {
    const sent = vi.fn();
    mgr.onUpdate(sent);
    const peer = new Y.Doc();
    peer.getMap('tokens').set('t1', { id: 't1' });

    mgr.loadSnapshot(snapshotOf(peer), 1000);

    expect(sent).not.toHaveBeenCalled();
  });

  it('keeps the drawings signal live across a snapshot load', () => {
    const root = mgr.drawings.get('root');
    const peer = new Y.Doc();
    peer.getArray('drawings').push([{ id: 's1' }]);
    mgr.loadSnapshot(snapshotOf(peer), 1000);

    mgr.drawingsArray.push([{ id: 's2' }]);

    expect(root.value.map((s) => s.id)).toEqual(['s1', 's2']);
  });
});

describe('loadInitialState with no snapshot in the room', () => {
  it('leaves the loaded collections alone', async () => {
    const api = { receiveStateEvents: vi.fn(async () => []) };
    const sm = {
      widgetManager: { getApi: () => api },
      tokens: new Map([['t1', { id: 't1' }]]),
      refreshing: false,
    };

    await loadInitialState(sm);

    expect(sm.tokens.get('t1')).toEqual({ id: 't1' });
  });
});
