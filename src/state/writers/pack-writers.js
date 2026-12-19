/** Pack import: write the entries `planPackImport` accepted, all in one Yjs transaction. */

import { requireGM } from './require-gm.js';

/** @param {{ entries: Record<string, any[]> }} plan */
export async function importPack(sm, plan) {
  requireGM(sm, 'import a pack');
  sm.yjs.doc.transact(() => {
    for (const [collection, entries] of Object.entries(plan.entries)) {
      for (const entry of entries) sm.yjs[`${collection}Map`].set(entry.id, entry);
    }
  }, 'pack-import');
}
