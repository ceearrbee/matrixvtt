/**
 * The drawings bridge keeps sm.drawings an array that mirrors the Y.Array,
 * for local pushes, remote updates and a cleared history alike.
 */
import * as Y from 'yjs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';

let sm;

beforeEach(() => {
  const widgetManager = {
    userId: '@gm:m',
    roomId: '!room:m',
    isWidgetStub: true,
    sendStateEvent: vi.fn().mockResolvedValue({}),
    getApi: () => null,
    init: vi.fn(),
  };
  sm = new StateManager(widgetManager, new SubscriptionManager());
});

afterEach(() => {
  sm.subscriptionManager.destroy();
  sm.yjs.destroy();
  sm.drawings = [];
});

describe('drawings Yjs bridge', () => {
  it('mirrors a local stroke push into sm.drawings', () => {
    sm.yjs.drawingsArray.push([{ id: 's1', type: 'pencil' }]);
    expect(sm.drawings).toEqual([{ id: 's1', type: 'pencil' }]);
  });

  it('mirrors strokes that arrive from a peer document', () => {
    const peer = new Y.Doc();
    peer.getArray('drawings').push([{ id: 's1' }, { id: 's2' }]);
    Y.applyUpdate(sm.yjs.doc, Y.encodeStateAsUpdate(peer));
    expect(sm.drawings.map((s) => s.id)).toEqual(['s1', 's2']);
  });

  it('leaves an empty array after the history is cleared', () => {
    sm.yjs.drawingsArray.push([{ id: 's1' }]);
    sm.yjs.drawingsArray.delete(0, sm.yjs.drawingsArray.length);
    expect(sm.drawings).toEqual([]);
    expect(() => sm.drawings.filter(() => true)).not.toThrow();
  });
});
