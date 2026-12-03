import { describe, it, expect, vi, afterEach } from 'vitest';
import { sendStateEvent, drainRetryQueue } from '../state/queue.js';
import { EVENT_TYPES } from '../utils/constants.js';

function makeSm(send) {
  return {
    _retryQueue: new Map(),
    _drainTimer: null,
    lastSentState: new Map(),
    widgetManager: { sendStateEvent: send, getRateLimitWait: () => 0 },
  };
}

describe('state/queue send contract', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stops the drain at the first 429 so later items are not sent out of order', async () => {
    vi.useFakeTimers();
    const rateLimit = Object.assign(new Error('Too Many Requests'), { status: 429 });
    const send = vi.fn().mockRejectedValueOnce(rateLimit).mockResolvedValue(undefined);
    const sm = makeSm(send);
    sm._retryQueue.set('a', { type: EVENT_TYPES.TOKEN, stateKey: 'tok-1', content: { x: 1 } });
    sm._retryQueue.set('b', { type: EVENT_TYPES.TOKEN, stateKey: 'tok-2', content: { x: 2 } });
    sm._retryQueue.set('c', { type: EVENT_TYPES.TOKEN, stateKey: 'tok-3', content: { x: 3 } });

    await drainRetryQueue(sm);

    expect(send).toHaveBeenCalledTimes(1);
    expect([...sm._retryQueue.keys()]).toEqual(['a', 'b', 'c']);
    clearTimeout(sm._drainTimer);
  });

  it('never writes systemConfig into the settings state event', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const sm = makeSm(send);

    await sendStateEvent(sm, EVENT_TYPES.SETTINGS, '', {
      name: 'x',
      gm_user_ids: ['@gm:example.org'],
      systemConfig: { id: 'custom', stats: [] },
    });

    expect(send).toHaveBeenCalledTimes(1);
    const payload = send.mock.calls[0][2];
    expect(payload).toEqual({ name: 'x', gm_user_ids: ['@gm:example.org'] });
    expect(payload).not.toHaveProperty('systemConfig');
  });
});
