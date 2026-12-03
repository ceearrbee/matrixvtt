/**
 * A failed power_levels read at startup must not leave the GM loaded as a
 * player with no snapshot: the load retries, and a load that never
 * succeeds is not reported as a good one.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { loadInitialState } from '../state/syncer.js';
import { init, destroy } from '../state/lifecycle.js';
import { EVENT_TYPES, YJS_EVENT_TYPES } from '../utils/constants.js';

const plEvent = {
  type: EVENT_TYPES.POWER_LEVELS,
  state_key: '',
  content: { users: { '@gm:s': 100 } },
};

function makeSm(receiveStateEvents) {
  return {
    refreshing: false,
    loaded: false,
    powerLevels: null,
    _retryQueue: new Map(),
    _debounceTimers: new Map(),
    subscribeToStateEvents: vi.fn(),
    subscriptionManager: { destroy: vi.fn() },
    widgetManager: { getApi: () => ({ receiveStateEvents }), userId: '@gm:s', isWidgetStub: true },
    loadInitialState() { return loadInitialState(this); },
  };
}

function failingPowerLevelReads(failures) {
  let plCalls = 0;
  return vi.fn(async (type) => {
    if (type !== EVENT_TYPES.POWER_LEVELS) return [];
    plCalls += 1;
    if (plCalls <= failures) throw new Error('widget request timed out');
    return [plEvent];
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('loadInitialState after a failed power_levels read', () => {
  it('retries the read and still loads the snapshot', async () => {
    vi.useFakeTimers();
    const receiveStateEvents = failingPowerLevelReads(1);
    const sm = makeSm(receiveStateEvents);
    const done = loadInitialState(sm);
    await vi.runAllTimersAsync();
    expect(await done).toBe(true);
    expect(sm.powerLevels).toEqual(plEvent.content);
    expect(receiveStateEvents).toHaveBeenCalledWith(YJS_EVENT_TYPES.SNAPSHOT);
  });

  it('reports failure when every attempt fails', async () => {
    vi.useFakeTimers();
    const sm = makeSm(failingPowerLevelReads(Infinity));
    const done = loadInitialState(sm);
    await vi.runAllTimersAsync();
    expect(await done).toBe(false);
    expect(sm.powerLevels).toBeNull();
    expect(sm.refreshing).toBe(false);
  });
});

describe('lifecycle init with a failed initial load', () => {
  it('does not mark the state loaded and keeps retrying until it succeeds', async () => {
    vi.useFakeTimers();
    const receiveStateEvents = failingPowerLevelReads(20);
    const sm = makeSm(receiveStateEvents);
    const started = init(sm);
    await vi.advanceTimersByTimeAsync(20_000);
    await started;
    expect(sm.loaded).toBe(false);

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(sm.loaded).toBe(true);
    expect(sm.powerLevels).toEqual(plEvent.content);
    destroy(sm);
  });
});
