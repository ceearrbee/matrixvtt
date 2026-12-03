// A failed snapshot publish leaves the doc dirty so the next flush tries again.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { startSnapshotScheduler } from '../state/snapshot-scheduler.js';

function makeSm() {
  let listener = null;
  return {
    emit: (evt) => listener?.(evt),
    yjs: { updates$: { subscribe: (fn) => { listener = fn; return { unsubscribe() {} }; } } },
  };
}

describe('snapshot scheduler retry', () => {
  afterEach(() => vi.useRealTimers());

  it('publishes again on the next periodic flush after a failed publish', async () => {
    vi.useFakeTimers();
    const sm = makeSm();
    const publish = vi.fn()
      .mockRejectedValueOnce(new Error('429'))
      .mockResolvedValue(undefined);
    const stop = startSnapshotScheduler(sm, { publish, debounceMs: 10, periodicMs: 100 });

    sm.emit({ origin: 'local' });
    await vi.advanceTimersByTimeAsync(20);
    expect(publish).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(100);
    expect(publish).toHaveBeenCalledTimes(2);
    stop();
  });
});
