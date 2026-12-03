/**
 * Drawing undo and redo run on the map undo history in sm.yjs.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { YjsManager } from '../YjsManager.js';
import {
  addDrawing,
  undoDrawing,
  redoDrawing,
  clearDrawings,
} from '../writer.js';

const managers = [];
afterEach(() => { managers.splice(0).forEach((m) => m.destroy()); });

function makeSm() {
  const yjs = new YjsManager('!r:m');
  managers.push(yjs);
  const drawingsArray = yjs.drawingsArray;
  const sm = {
    yjs,
    powerLevels: { users: { '@gm:m': 50 } },
    widgetManager: { userId: '@gm:m' },
    notifyUpdate: vi.fn(),
  };
  // sm.drawings is the array snapshot consumers read; in production the
  // YjsSignalBridge keeps it in sync with the Y.Array. For tests we mirror
  // it manually via the doc's update observer.
  Object.defineProperty(sm, 'drawings', {
    get() { return drawingsArray.toArray(); },
    set(_v) { /* writers don't assign sm.drawings directly anymore */ },
    configurable: true,
  });
  return sm;
}

describe('Drawing history (Undo/Redo)', () => {
  const stroke1 = { id: 's1', type: 'pencil', points: [[0,0]], color: '#f00', width: 2 };
  const stroke2 = { id: 's2', type: 'pencil', points: [[5,5]], color: '#0f0', width: 2 };

  it('addDrawing appends a stroke to the Yjs array', async () => {
    const sm = makeSm();
    await addDrawing(sm, stroke1);
    expect(sm.drawings).toContainEqual(expect.objectContaining(stroke1));
  });

  it('undoDrawing removes the most recent stroke', async () => {
    const sm = makeSm();
    await addDrawing(sm, stroke1);
    sm.yjs.undoManager.stopCapturing();
    await addDrawing(sm, stroke2);

    await undoDrawing(sm);

    expect(sm.drawings).not.toContainEqual(expect.objectContaining(stroke2));
    expect(sm.drawings).toContainEqual(expect.objectContaining(stroke1));
  });

  it('redoDrawing restores an undone stroke', async () => {
    const sm = makeSm();
    await addDrawing(sm, stroke1);
    await undoDrawing(sm);

    expect(sm.drawings).toHaveLength(0);

    await redoDrawing(sm);

    expect(sm.drawings).toContainEqual(expect.objectContaining(stroke1));
  });

  it('adding a new stroke clears the redo stack', async () => {
    const sm = makeSm();
    await addDrawing(sm, stroke1);
    await undoDrawing(sm);
    await addDrawing(sm, stroke2);

    expect(await redoDrawing(sm)).toBe(false);
    expect(sm.drawings).toEqual([expect.objectContaining(stroke2)]);
  });

  it('undo is a no-op when history is empty', async () => {
    const sm = makeSm();
    await undoDrawing(sm);
    expect(sm.drawings).toEqual([]);
  });

  it('redo is a no-op when future is empty', async () => {
    const sm = makeSm();
    await redoDrawing(sm);
    expect(sm.drawings).toEqual([]);
  });

  it('clearDrawings empties the Y.Array', async () => {
    const sm = makeSm();
    await addDrawing(sm, stroke1);
    await addDrawing(sm, stroke2);

    await clearDrawings(sm);

    expect(sm.drawings).toHaveLength(0);
  });
});
