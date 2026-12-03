/**
 * The history backfill notice must match what the real pager did. A pager
 * that cannot fetch (stopped adapter, sdk without createMessagesRequest)
 * ends paging at once. Only the unfiltered fallback blames sync data.
 */
import { describe, it, expect, vi } from 'vitest';
import { MatrixApiAdapter } from '../client/MatrixApiAdapter.js';
import { backfillRecentHistory } from '../ui/log-panel.js';

const SYNC_NOTICE = /dominated by sync data/i;

const chatEvent = (id) => ({
  type: 'm.room.message',
  event_id: id,
  sender: '@p:hs',
  origin_server_ts: 1,
  content: { msgtype: 'm.text', body: `msg ${id}` },
});
const yjsEvent = (id) => ({ type: 'com.matrixvtt.yjs.update', event_id: id, content: {} });

function makeUi(api) {
  return /** @type {any} */ ({
    activityLog: [],
    _seenLogEventIds: new Set(),
    widgetManager: { getApi: () => api },
  });
}

function adapterWith(sdk) {
  return new MatrixApiAdapter({ sdk }, '!r:hs');
}

const fakeClientSdk = () => ({ on: () => {}, removeListener: () => {}, scrollback: async (room) => room });

describe('pager that cannot fetch', () => {
  it('stops after one request on a stopped adapter and adds no notice', async () => {
    const adapter = adapterWith({ ...fakeClientSdk(), createMessagesRequest: vi.fn() });
    adapter.stopSync();
    const spy = vi.spyOn(adapter, 'getChatMessages');
    const ui = makeUi(adapter);

    await backfillRecentHistory(ui, { minEntries: 5, maxPages: 12 });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(adapter.hasMoreChatHistory).toBe(false);
    expect(ui.activityLog).toHaveLength(0);
  });

  it('stops after one request when the sdk has no createMessagesRequest', async () => {
    const adapter = adapterWith(fakeClientSdk());
    const spy = vi.spyOn(adapter, 'getChatMessages');
    const ui = makeUi(adapter);

    await backfillRecentHistory(ui, { minEntries: 5, maxPages: 12 });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(adapter.hasMoreChatHistory).toBe(false);
    expect(ui.activityLog).toHaveLength(0);
  });
});

describe('filtered path', () => {
  it('adds no notice when the room start is reached with few chat entries', async () => {
    const createMessagesRequest = vi.fn()
      .mockResolvedValueOnce({ chunk: [chatEvent('c1'), chatEvent('c2')], end: null });
    const adapter = adapterWith({ ...fakeClientSdk(), createMessagesRequest });
    const ui = makeUi(adapter);

    await backfillRecentHistory(ui, { minEntries: 25, maxPages: 12 });

    expect(ui.activityLog).toHaveLength(2);
    expect(createMessagesRequest).toHaveBeenCalledTimes(1);
  });

  it('states the plain count, not sync data, when the page budget runs out', async () => {
    globalThis.expectConsoleWarning(/history backfill hit the 2-page budget/);
    const createMessagesRequest = vi.fn(async () => ({ chunk: [yjsEvent('y')], end: 'tok' }));
    const adapter = adapterWith({ ...fakeClientSdk(), createMessagesRequest });
    const ui = makeUi(adapter);

    await backfillRecentHistory(ui, { minEntries: 5, maxPages: 2 });

    expect(createMessagesRequest).toHaveBeenCalledTimes(2);
    expect(ui.activityLog).toHaveLength(1);
    expect(ui.activityLog[0].text).toBe('Only 0 chat entries found in the last 2 pages of history.');
    expect(ui.activityLog[0].text).not.toMatch(SYNC_NOTICE);
  });
});

describe('unfiltered fallback path', () => {
  it('blames sync data when the page budget runs out', async () => {
    globalThis.expectConsoleWarning(/history backfill hit the 2-page budget/);
    const api = {
      hasMoreHistory: true,
      getMessages: vi.fn(async () => ({ chunk: [yjsEvent('y')] })),
    };
    const ui = makeUi(api);

    await backfillRecentHistory(ui, { minEntries: 5, maxPages: 2 });

    expect(api.getMessages).toHaveBeenCalledTimes(2);
    expect(ui.activityLog).toHaveLength(1);
    expect(ui.activityLog[0].text).toMatch(SYNC_NOTICE);
  });

  it('adds no notice when the budget is not exhausted', async () => {
    const api = { hasMoreHistory: false, getMessages: vi.fn() };
    const ui = makeUi(api);
    await backfillRecentHistory(ui, { minEntries: 5, maxPages: 2 });
    expect(ui.activityLog).toHaveLength(0);
  });
});
