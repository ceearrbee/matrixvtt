/**
 * The keyed bridge subscribes only new ids, unsubscribes removed ones,
 * and fills the local collection in a single write.
 */

import * as Y from 'yjs';
import { describe, it, expect, vi } from 'vitest';
import { signal } from '@preact/signals';
import { wireYjsBridges, KEYED_COLLECTIONS } from '../state/stateManager-yjs-bridges.js';
import { ReactiveMap } from '../state/reactive-map.js';

function makeSubscriptionManager() {
  const active = new Map();
  const subscribeCalls = [];
  const unsubscribeCalls = [];
  return {
    subscribeCalls,
    unsubscribeCalls,
    subscribe(name, source, onNext) {
      subscribeCalls.push(name);
      if (active.has(name)) active.get(name)();
      const dispose = source.subscribe(onNext);
      active.set(name, dispose);
      return { unsubscribe: () => { dispose(); active.delete(name); } };
    },
    unsubscribe(name) {
      unsubscribeCalls.push(name);
      const dispose = active.get(name);
      if (dispose) { dispose(); active.delete(name); }
    },
  };
}

/** Minimal keyed Yjs collection: an `ids` signal plus per-id signals. */
function makeYjsCollection() {
  const ids = signal([]);
  const perId = new Map();
  return {
    ids,
    get(id) { return perId.get(id); },
    _set(id, value) {
      if (!perId.has(id)) perId.set(id, signal(value));
      else perId.get(id).value = value;
    },
    _publishIds() { ids.value = [...perId.keys()]; },
  };
}

const EMPTY_KEYED = () => ({ ids: signal([]), get: () => null });

function countingSignal() {
  let current = new Map();
  const sig = { writes: 0 };
  Object.defineProperty(sig, 'value', {
    get: () => current,
    set: (next) => { sig.writes += 1; current = next; },
  });
  return sig;
}

function makeStateManager(tokensCollection, localSignal = countingSignal()) {
  const fogDoc = new Y.Doc();
  const local = new ReactiveMap(localSignal);
  const subscriptionManager = makeSubscriptionManager();
  const fields = KEYED_COLLECTIONS.filter((f) => f !== 'tokens');
  const sm = {
    subscriptionManager,
    tokens: local,
    yjs: {
      tokens: tokensCollection,
      drawings: { ...EMPTY_KEYED(), get: () => null },
      fogMap: fogDoc.getMap('fog'),
      fogCellsMap: fogDoc.getMap('fogCells'),
      initiative: EMPTY_KEYED(),
      settings: EMPTY_KEYED(),
      onDivergence: () => {},
    },
    isGM: () => true,
    widgetManager: { userId: '@gm:server' },
  };
  for (const f of fields) {
    sm[f] = new ReactiveMap(countingSignal());
    sm.yjs[f] = EMPTY_KEYED();
  }
  return sm;
}

function tokenSubscribeCalls(sm) {
  return sm.subscriptionManager.subscribeCalls.filter((n) => n.startsWith('yjs:tokens:'));
}

describe('bridgeKeyedCollection incremental subscription', () => {
  it('subscribes each existing id exactly once on the first id emission', () => {
    const tokens = makeYjsCollection();
    const sm = makeStateManager(tokens);
    for (const id of ['a', 'b', 'c']) tokens._set(id, { id });

    wireYjsBridges(sm);
    tokens._publishIds();

    expect(tokenSubscribeCalls(sm).sort()).toEqual(
      ['yjs:tokens:a', 'yjs:tokens:b', 'yjs:tokens:c'],
    );
    expect([...sm.tokens.keys()].sort()).toEqual(['a', 'b', 'c']);
  });

  it('subscribes only the new id when one entity is added', () => {
    const tokens = makeYjsCollection();
    const sm = makeStateManager(tokens);
    for (const id of ['a', 'b', 'c']) tokens._set(id, { id });
    wireYjsBridges(sm);
    tokens._publishIds();
    sm.subscriptionManager.subscribeCalls.length = 0;

    tokens._set('d', { id: 'd' });
    tokens._publishIds();

    expect(tokenSubscribeCalls(sm)).toEqual(['yjs:tokens:d']);
    expect(sm.tokens.get('d')).toEqual({ id: 'd' });
  });

  it('unsubscribes a removed id and drops it from the local map', () => {
    const tokens = makeYjsCollection();
    const sm = makeStateManager(tokens);
    for (const id of ['a', 'b']) tokens._set(id, { id });
    wireYjsBridges(sm);
    tokens._publishIds();

    tokens.ids.value = ['a'];

    expect(sm.subscriptionManager.unsubscribeCalls).toContain('yjs:tokens:b');
    expect(sm.tokens.has('b')).toBe(false);
    expect(sm.tokens.has('a')).toBe(true);
  });

  it('still delivers later per-entity updates for ids kept across emissions', () => {
    const tokens = makeYjsCollection();
    const sm = makeStateManager(tokens);
    tokens._set('a', { id: 'a', col: 0 });
    wireYjsBridges(sm);
    tokens._publishIds();

    tokens._set('b', { id: 'b' });
    tokens._publishIds();
    tokens._set('a', { id: 'a', col: 7 });

    expect(sm.tokens.get('a')).toEqual({ id: 'a', col: 7 });
  });

  it('re-subscribes an id that was removed and later re-added', () => {
    const tokens = makeYjsCollection();
    const sm = makeStateManager(tokens);
    tokens._set('a', { id: 'a' });
    tokens._set('b', { id: 'b' });
    wireYjsBridges(sm);
    tokens._publishIds();

    tokens.ids.value = ['a'];
    sm.subscriptionManager.subscribeCalls.length = 0;
    tokens.ids.value = ['a', 'b'];

    expect(tokenSubscribeCalls(sm)).toEqual(['yjs:tokens:b']);
    expect(sm.tokens.has('b')).toBe(true);
  });

  it('scales the removal scan without a per-key linear id lookup', () => {
    const tokens = makeYjsCollection();
    const sm = makeStateManager(tokens);
    const ids = [];
    for (let i = 0; i < 300; i++) { const id = `t${i}`; ids.push(id); tokens._set(id, { id }); }
    wireYjsBridges(sm);
    tokens._publishIds();

    const includes = vi.spyOn(Array.prototype, 'includes');
    tokens._set('t300', { id: 't300' });
    tokens._publishIds();
    const calls = includes.mock.calls.length;
    includes.mockRestore();

    expect(calls).toBeLessThan(50);
    expect(tokenSubscribeCalls(sm).slice(-1)).toEqual(['yjs:tokens:t300']);
  });

  it('fills the local map with one write when many ids arrive together', () => {
    const tokens = makeYjsCollection();
    const localSignal = countingSignal();
    const sm = makeStateManager(tokens, localSignal);
    for (let i = 0; i < 50; i++) tokens._set(`t${i}`, { id: `t${i}` });
    wireYjsBridges(sm);
    localSignal.writes = 0;

    tokens._publishIds();

    expect(sm.tokens.size).toBe(50);
    expect(localSignal.writes).toBe(1);
  });
});
