import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { writeFog, addFogCells, readFog } from '../state/fog-store.js';

function makeYjs() {
  const doc = new Y.Doc();
  return { doc, fogMap: doc.getMap('fog'), fogCellsMap: doc.getMap('fogCells') };
}

function legacyRoom() {
  const yjs = makeYjs();
  yjs.fogMap.set('m1', { mode: 'hidden', revealed: ['1,1', '2,2'] });
  return yjs;
}

describe('fog written by 1.2.x, which kept revealed cells inside the fog entry', () => {
  it('reads the revealed cells back', () => {
    const fog = readFog(legacyRoom()).get('m1');
    expect(fog.mode).toBe('hidden');
    expect([...fog.revealed].sort()).toEqual(['1,1', '2,2']);
  });

  it('lists a cell once when it is in both the old list and the new cells', () => {
    const yjs = legacyRoom();
    addFogCells(yjs, 'm1', ['2,2', '3,3']);
    expect([...readFog(yjs).get('m1').revealed].sort()).toEqual(['1,1', '2,2', '3,3']);
  });

  it('moves the old list into per-cell keys on the next full write', () => {
    const yjs = legacyRoom();
    const fog = readFog(yjs).get('m1');
    writeFog(yjs, 'm1', { ...fog, revealed: fog.revealed.filter((c) => c !== '1,1') });
    expect(yjs.fogMap.get('m1')).toEqual({ mode: 'hidden' });
    expect(readFog(yjs).get('m1').revealed).toEqual(['2,2']);
  });

  it('reads and rewrites an entry whose revealed list is null', () => {
    const yjs = makeYjs();
    yjs.fogMap.set('m1', { mode: 'hidden', revealed: null });
    const fog = readFog(yjs).get('m1');
    expect(fog.revealed).toEqual([]);
    expect(() => writeFog(yjs, 'm1', { mode: 'hidden', revealed: null })).not.toThrow();
    expect(yjs.fogMap.get('m1')).toEqual({ mode: 'hidden' });
  });
});
