/**
 * A failed history page is an error to show, not the start of the room:
 * "Load older" stays available and the user hears about the failure.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { loadMoreHistory, backfillRecentHistory } from '../ui/log-panel.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';
import { VTT_EVENTS } from '../utils/constants.js';

function makeUi(api) {
  return /** @type {any} */ ({
    activityLog: [],
    _seenLogEventIds: new Set(),
    widgetManager: { getApi: () => api },
  });
}

function failingApi() {
  return {
    hasMoreHistory: true,
    getMessages: vi.fn().mockRejectedValue(new VTTError(ErrorType.NETWORK, 'Could not load older messages')),
  };
}

const errors = [];
const onError = (e) => errors.push(e.detail);
window.addEventListener(VTT_EVENTS.ERROR, onError);

afterEach(() => { errors.length = 0; });

describe('loadMoreHistory after a failed page', () => {
  it('surfaces the error and keeps the button available', async () => {
    expectConsoleError('[ErrorNotification] [network] Could not load older messages');
    const api = failingApi();
    const ui = makeUi(api);
    await loadMoreHistory(ui);
    expect(errors).toHaveLength(1);
    expect(api.hasMoreHistory).toBe(true);
    expect(ui._logLoadingHistory).toBe(false);
  });
});

describe('backfillRecentHistory after a failed page', () => {
  it('stops paging at the first failure', async () => {
    const api = failingApi();
    const ui = makeUi(api);
    await expect(backfillRecentHistory(ui)).rejects.toBeInstanceOf(VTTError);
    expect(api.getMessages).toHaveBeenCalledTimes(1);
    expect(ui.activityLog).toEqual([]);
  });
});
