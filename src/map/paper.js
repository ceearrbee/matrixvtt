import { logger } from '../utils/logger.js';

/** @type {typeof import('./paper-sheet.js') | null} */
let paper = null;
/** @type {Promise<void> | null} */
let loading = null;

/** The drawing code for map sheets, or null in a look without them and until it has loaded. */
export function paperOf(mr) {
  if (!mr._colors?.mapSheet) return null;
  if (paper) return paper;
  loading ??= import('./paper-sheet.js').then(
    (m) => { paper = m; },
    (err) => logger.warn('map', 'The map paper did not load', err),
  );
  if (!mr._awaitsPaper) {
    mr._awaitsPaper = true;
    loading.then(() => { if (mr.stage) mr.render(); });
  }
  return null;
}
