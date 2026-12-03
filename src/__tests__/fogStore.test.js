import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { writeFog, addFogCells, deleteFog, readFog } from '../state/fog-store.js';

function makeYjs() {
  const doc = new Y.Doc();
  return { doc, fogMap: doc.getMap('fog'), fogCellsMap: doc.getMap('fogCells') };
}

function cellsOf(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(`${i % 50},${Math.floor(i / 50)}`);
  return out;
}

function updateBytes(yjs, fn) {
  let bytes = 0;
  const onUpdate = (update) => { bytes += update.length; };
  yjs.doc.on('update', onUpdate);
  fn();
  yjs.doc.off('update', onUpdate);
  return bytes;
}

describe('fog store', () => {
  it('reads back the mode and revealed cells it wrote', () => {
    const yjs = makeYjs();
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: ['1,1', '2,2'] });
    const fog = readFog(yjs).get('m1');
    expect(fog.mode).toBe('hidden');
    expect([...fog.revealed].sort()).toEqual(['1,1', '2,2']);
  });

  it('keeps the revealed list out of the per-map settings entry', () => {
    const yjs = makeYjs();
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: ['1,1'] });
    expect(yjs.fogMap.get('m1')).toEqual({ mode: 'hidden' });
  });

  it('sends only the changed cell when one more cell is revealed', () => {
    const yjs = makeYjs();
    const many = cellsOf(2000);
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: many });
    const bytes = updateBytes(yjs, () => {
      writeFog(yjs, 'm1', { mode: 'hidden', revealed: [...many, '49,99'] });
    });
    expect(bytes).toBeLessThan(200);
  });

  it('hides a cell by deleting it', () => {
    const yjs = makeYjs();
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: ['1,1', '2,2'] });
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: ['2,2'] });
    expect(readFog(yjs).get('m1').revealed).toEqual(['2,2']);
  });

  it('adds cells without touching the ones already revealed', () => {
    const yjs = makeYjs();
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: cellsOf(500) });
    const bytes = updateBytes(yjs, () => addFogCells(yjs, 'm1', ['0,0', '49,99']));
    expect(bytes).toBeLessThan(200);
    expect(readFog(yjs).get('m1').revealed).toContain('49,99');
  });

  it('keeps each map separate and deletes one map at a time', () => {
    const yjs = makeYjs();
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: ['1,1'] });
    writeFog(yjs, 'm2', { mode: 'revealed', revealed: ['3,3'] });
    deleteFog(yjs, 'm1');
    const fog = readFog(yjs);
    expect(fog.has('m1')).toBe(false);
    expect(fog.get('m2')).toEqual({ mode: 'revealed', revealed: ['3,3'] });
    expect([...yjs.fogCellsMap.keys()]).toEqual(['m2|3,3']);
  });

  it('gives a map with cells but no settings the hidden mode', () => {
    const yjs = makeYjs();
    addFogCells(yjs, 'm1', ['1,1']);
    expect(readFog(yjs).get('m1')).toEqual({ mode: 'hidden', revealed: ['1,1'] });
  });

  it('drops version fields callers pass in', () => {
    const yjs = makeYjs();
    writeFog(yjs, 'm1', { mode: 'hidden', revealed: [], base_version: 3, version: 4 });
    expect(yjs.fogMap.get('m1')).toEqual({ mode: 'hidden' });
  });
});
