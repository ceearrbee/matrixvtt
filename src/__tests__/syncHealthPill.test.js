/**
 * The sync pill follows the standalone sync loop: an ERROR turns it off,
 * a dead loop keeps it off, and the next healthy sync turns it back on.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { MatrixApiAdapter } from '../client/MatrixApiAdapter.js';
import { setupSyncListeners } from '../ui/lifecycle-init.js';
import { syncOkSignal } from '../state/ui-signals.js';
import { VTT_EVENTS } from '../utils/constants.js';

function makeAdapter() {
  const handlers = {};
  const sdk = { on: (name, fn) => { handlers[name] = fn; } };
  new MatrixApiAdapter({ sdk }, '!r:x');
  return handlers;
}

function count(name) {
  const seen = [];
  const fn = () => seen.push(name);
  window.addEventListener(name, fn);
  return { seen, stop: () => window.removeEventListener(name, fn) };
}

let ui;

afterEach(() => {
  if (!ui) return;
  for (const name of [VTT_EVENTS.SYNC_ERROR, VTT_EVENTS.SYNC_DEAD]) {
    window.removeEventListener(name, ui._onSyncError);
  }
  window.removeEventListener(VTT_EVENTS.SYNC_RECOVERED, ui._onSyncRecovered);
  ui._disposeOfflineBanner?.();
  ui = null;
});

describe('standalone sync errors', () => {
  it('dispatch SYNC_ERROR once per failing run', () => {
    const handlers = makeAdapter();
    const errors = count(VTT_EVENTS.SYNC_ERROR);
    handlers.sync('PREPARED');
    handlers.sync('ERROR');
    handlers.sync('ERROR');
    errors.stop();
    expect(errors.seen).toHaveLength(1);
  });

  it('dispatch SYNC_RECOVERED when the loop syncs again', () => {
    const handlers = makeAdapter();
    handlers.sync('PREPARED');
    handlers.sync('ERROR');
    const recovered = count(VTT_EVENTS.SYNC_RECOVERED);
    handlers.sync('SYNCING');
    recovered.stop();
    expect(recovered.seen).toHaveLength(1);
  });
});

describe('sync pill listeners', () => {
  it('turn the pill off on SYNC_DEAD', () => {
    ui = { widgetManager: { getApi: () => ({ isSyncHealthy: () => true }) }, _updateSyncBanner() {}, _refreshApiStatus() {} };
    setupSyncListeners(ui);
    expect(syncOkSignal.value).toBe(true);
    window.dispatchEvent(new CustomEvent(VTT_EVENTS.SYNC_DEAD));
    expect(syncOkSignal.value).toBe(false);
  });
});
