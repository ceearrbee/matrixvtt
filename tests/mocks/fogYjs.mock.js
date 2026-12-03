import * as Y from 'yjs';
import { readFog } from '../../src/state/fog-store.js';

/**
 * Give a test state manager a real fog doc. `sm.fog` reads the active
 * map's fog back from it, as the Yjs bridge does in the app.
 */
export function attachFogYjs(sm) {
  const doc = new Y.Doc();
  sm.yjs = { ...sm.yjs, doc, fogMap: doc.getMap('fog'), fogCellsMap: doc.getMap('fogCells') };
  Object.defineProperty(sm, 'fog', {
    configurable: true,
    get: () => readFog(sm.yjs).get(sm.activeMapId) ?? { mode: 'hidden', revealed: [] },
  });
  return sm;
}
