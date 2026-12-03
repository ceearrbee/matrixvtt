import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { YjsManager } from '../state/YjsManager.js';
import { classifyVectors } from '../state/yjs-diff-sync.js';

describe('Corrupted Yjs Vector and Snapshot Handling', () => {
  it('loadSnapshot returns false and preserves snapshot marker on corrupt binary payload', () => {
    const mgr = new YjsManager('!test:hs');
    mgr._snapshotMarker = 100;
    const corrupt = new Uint8Array([255, 255, 0, 1, 2]);
    const res = mgr.loadSnapshot(corrupt, 200);
    expect(res).toBe(false);
    expect(mgr._snapshotMarker).toBe(100);
  });

  it('compareStateVector returns clean false flags on invalid binary vector', () => {
    const mgr = new YjsManager('!test:hs');
    const corrupt = new Uint8Array([255, 255, 255]);
    const res = mgr.compareStateVector(corrupt);
    expect(res).toEqual({ behind: false, ahead: false, forked: false, weAreBehind: false, weAreAhead: false });
  });

  it('classifyVectors returns clean false flags on invalid binary vector', () => {
    const valid = Y.encodeStateVector(new Y.Doc());
    const corrupt = new Uint8Array([255, 255, 255]);
    expect(classifyVectors(valid, corrupt)).toEqual({ peerBehind: false, peerAhead: false });
    expect(classifyVectors(corrupt, valid)).toEqual({ peerBehind: false, peerAhead: false });
  });
});
