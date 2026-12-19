/**
 * Undo and redo cover every map edit this client made, and never undo
 * an edit that arrived from someone else.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as Y from 'yjs';
import { YjsManager } from '../state/YjsManager.js';
import { clearAllState } from '../state/stateManager-clear.js';
import { undoDrawing, redoDrawing } from '../state/writers/world-writers.js';

let yjs;
beforeEach(() => { yjs = new YjsManager('!room:test'); });
afterEach(() => { yjs.destroy(); });

function remoteEdit(edit) {
  const other = new Y.Doc();
  Y.applyUpdate(other, Y.encodeStateAsUpdate(yjs.doc));
  const before = Y.encodeStateVector(other);
  edit(other);
  Y.applyUpdate(yjs.doc, Y.encodeStateAsUpdate(other, before), 'remote');
  other.destroy();
}

describe('map undo', () => {
  it('reports nothing to undo on a fresh doc', () => {
    expect(yjs.undo()).toBe(false);
    expect(yjs.redo()).toBe(false);
  });

  it('undoes and redoes a token move', () => {
    yjs.tokensMap.set('t1', { col: 1 });
    yjs.undoManager.stopCapturing();
    yjs.tokensMap.set('t1', { col: 5 });
    expect(yjs.undo()).toBe(true);
    expect(yjs.tokensMap.get('t1')).toEqual({ col: 1 });
    expect(yjs.redo()).toBe(true);
    expect(yjs.tokensMap.get('t1')).toEqual({ col: 5 });
  });

  it('leaves map creation out of the undo history', () => {
    yjs.mapsMap.set('m1', { name: 'Keep' });
    expect(yjs.undo()).toBe(false);
  });

  it('covers walls, lights, pins, templates, drawings and fog', () => {
    yjs.wallsMap.set('w', {});
    yjs.lightsMap.set('l', {});
    yjs.pinsMap.set('p', {});
    yjs.templatesMap.set('tp', {});
    yjs.drawingsArray.push([{ id: 'd' }]);
    yjs.fogMap.set('m', { revealed: ['1,1'] });
    expect(yjs.undo()).toBe(true);
    for (const name of ['wallsMap', 'lightsMap', 'pinsMap', 'templatesMap', 'fogMap']) {
      expect(yjs[name].size).toBe(0);
    }
    expect(yjs.drawingsArray.length).toBe(0);
  });

  it('leaves non-map collections alone', () => {
    yjs.charactersMap.set('c', { name: 'Kael' });
    expect(yjs.undo()).toBe(false);
    expect(yjs.charactersMap.get('c')).toEqual({ name: 'Kael' });
  });

  it('never undoes a remote edit', () => {
    remoteEdit((doc) => doc.getMap('tokens').set('theirs', { col: 2 }));
    expect(yjs.undo()).toBe(false);
    expect(yjs.tokensMap.get('theirs')).toEqual({ col: 2 });
  });

  it('undoes only the local edit when both clients touched the map', () => {
    yjs.tokensMap.set('mine', { col: 1 });
    remoteEdit((doc) => doc.getMap('walls').set('theirs', {}));
    expect(yjs.undo()).toBe(true);
    expect(yjs.tokensMap.has('mine')).toBe(false);
    expect(yjs.wallsMap.has('theirs')).toBe(true);
  });

  it('is what the drawing undo and redo writers run, for players too', async () => {
    const sm = { yjs, isGM: () => false };
    yjs.drawingsArray.push([{ id: 'd' }]);
    expect(await undoDrawing(sm)).toBe(true);
    expect(yjs.drawingsArray.length).toBe(0);
    expect(await redoDrawing(sm)).toBe(true);
    expect(yjs.drawingsArray.length).toBe(1);
  });

  it('forgets the history when the campaign is wiped', () => {
    yjs.tokensMap.set('t1', { col: 1 });
    const sm = /** @type {any} */ ({
      yjs, tokens: new Map(), characters: new Map(), npcs: new Map(), items: new Map(),
      spells: new Map(), handouts: new Map(), tables: new Map(), pins: new Map(),
      clocks: new Map(), paths: new Map(), guides: new Map(), guideProgress: new Map(),
      templates: new Map(), walls: new Map(), lights: new Map(), maps: new Map(),
      pages: new Map(), lastSentState: new Map(), _retryQueue: new Map(), _debounceTimers: new Map(),
    });
    clearAllState(sm, { clearYjs: true });
    expect(yjs.undo()).toBe(false);
    expect(yjs.tokensMap.size).toBe(0);
  });
});
