/**
 * Debounced writes for types with no Yjs map fall back to sendStateEvent,
 * which throws permission and validation errors. The debounce timer is the
 * boundary: it must surface them instead of leaving an unhandled rejection.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { debouncedSend } from '../persistence.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { VTT_EVENTS } from '../../utils/constants.js';

const OTHER_TYPE = 'com.vtt.no-yjs-map';

function makeSm(sendStateEvent) {
  return /** @type {any} */ ({ _debounceTimers: new Map(), sendStateEvent, yjs: {} });
}

let errors;
const onError = (e) => errors.push(e.detail);

beforeEach(() => {
  vi.useFakeTimers();
  errors = [];
  window.addEventListener(VTT_EVENTS.ERROR, onError);
});
afterEach(() => {
  window.removeEventListener(VTT_EVENTS.ERROR, onError);
  vi.useRealTimers();
});

describe('debouncedSend fallback to sendStateEvent', () => {
  it('shows a permission error from the send instead of leaving it unhandled', async () => {
    const denied = new VTTError(ErrorType.PERMISSION, 'You do not have permission to send that.');
    expectConsoleError(/permission/);
    const sm = makeSm(vi.fn().mockRejectedValue(denied));

    debouncedSend(sm, OTHER_TYPE, 'k', { a: 1 }, 10);
    await vi.advanceTimersByTimeAsync(10);

    expect(sm.sendStateEvent).toHaveBeenCalledWith(OTHER_TYPE, 'k', { a: 1 });
    expect(errors).toHaveLength(1);
    expect(errors[0].error).toBe(denied);
  });

  it('waits for the send to finish before it resolves the timer callback', async () => {
    let finish;
    const sm = makeSm(vi.fn(() => new Promise((resolve) => { finish = resolve; })));

    debouncedSend(sm, OTHER_TYPE, 'k', {}, 10);
    await vi.advanceTimersByTimeAsync(10);
    expect(errors).toHaveLength(0);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(errors).toHaveLength(0);
  });

  it('still clears the timer entry when the send fails', async () => {
    expectConsoleError(/bad/);
    const sm = makeSm(vi.fn().mockRejectedValue(new VTTError(ErrorType.VALIDATION, 'bad')));
    debouncedSend(sm, OTHER_TYPE, 'k', {}, 10);
    await vi.advanceTimersByTimeAsync(10);
    expect(sm._debounceTimers.size).toBe(0);
  });
});
