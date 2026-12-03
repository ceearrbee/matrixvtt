import { describe, it, expect, vi, afterEach } from 'vitest';
import { sendStateEvent, drainRetryQueue } from '../state/queue.js';
import { YJS_EVENT_TYPES } from '../state/YjsManager.js';

function rateLimited() {
  return Object.assign(new Error('Too Many Requests'), { httpStatus: 429 });
}

function makeSm(send) {
  return {
    _retryQueue: new Map(),
    _drainTimer: null,
    lastSentState: new Map(),
    settings: {},
    powerLevels: null,
    widgetManager: { sendStateEvent: send, getRateLimitWait: () => 0 },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('a newer write to a key parked after a 429', () => {
  it('lands last, so the drain never resends the stale parked content', async () => {
    vi.useFakeTimers();
    const room = new Map();
    const sent = [];
    const send = vi.fn()
      .mockRejectedValueOnce(rateLimited())
      .mockImplementation(async (type, key, content) => {
        sent.push(content);
        room.set(`${type}:${key}`, content);
      });
    const sm = makeSm(send);
    const type = YJS_EVENT_TYPES.SNAPSHOT;

    await sendStateEvent(sm, type, 'chunk-0', { v: 1 });
    await sendStateEvent(sm, type, 'chunk-0', { v: 2 });
    await drainRetryQueue(sm);

    expect(room.get(`${type}:chunk-0`)).toEqual({ v: 2 });
    expect(sent).toEqual([{ v: 2 }]);
    expect(sm._retryQueue.size).toBe(0);
  });
});
