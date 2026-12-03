/**
 * useLogCollapse: the GM's edit tools fold the log, a phone and a player
 * never fold it, the unread count follows new entries, and focus follows
 * the log across the swap. Tested through a probe that prints the hook's
 * result, since LogContainer tests only see it through the DOM it draws.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useLogCollapse } from '../ui/use-log-collapse.js';
import {
  activeMapToolSignal, oneShotMapModeSignal, logCollapsedSignal, logOverrideToolSignal,
  resetUiSignals, bumpLogVersion,
} from '../state/ui-signals.js';
import { showLog } from '../ui/log-collapse.js';

let host;
let latest;

function Probe({ ui }) {
  const result = useLogCollapse(ui);
  latest = result;
  return h('div', { ref: result.rootRef }, [
    result.collapsed
      ? h('button', { ref: result.stripRef, id: 'strip' }, 'Show log')
      : h('div', { ref: result.contentRef, id: 'content', tabIndex: -1 }, h('input', { id: 'inside' })),
  ]);
}

const makeUi = (isGM, activityLog = []) => /** @type {any} */ ({ activityLog, state: { isGM: () => isGM } });
const mount = (ui) => act(() => { render(h(Probe, { ui }), host); });

beforeEach(() => {
  resetUiSignals();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(() => {
  render(null, host);
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  resetUiSignals();
});

describe('useLogCollapse collapse state', () => {
  it('stays open on the pointer tool and reports that tool', () => {
    mount(makeUi(true));
    expect(latest.collapsed).toBe(false);
    expect(latest.tool).toBe('pointer');
  });

  it('collapses for a GM when an edit tool is picked', () => {
    mount(makeUi(true));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(latest.collapsed).toBe(true);
    expect(latest.tool).toBe('wall');
  });

  it('uses an armed fog area as the tool', () => {
    mount(makeUi(true));
    act(() => { oneShotMapModeSignal.value = { kind: 'area', mode: 'reveal' }; });
    expect(latest.tool).toBe('fog-reveal');
    expect(latest.collapsed).toBe(true);
  });

  it('never collapses for a player', () => {
    mount(makeUi(false));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(latest.collapsed).toBe(false);
  });

  it('never collapses on a phone', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true, addEventListener: () => {}, removeEventListener: () => {},
    }));
    mount(makeUi(true));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(latest.collapsed).toBe(false);
  });

  it('opens again after Show log and drops the override when the tool changes', () => {
    mount(makeUi(true));
    act(() => { activeMapToolSignal.value = 'wall'; });
    act(() => showLog('wall'));
    expect(latest.collapsed).toBe(false);
    expect(logOverrideToolSignal.value).toBe('wall');
    act(() => { activeMapToolSignal.value = 'light'; });
    expect(logOverrideToolSignal.value).toBeNull();
    expect(latest.collapsed).toBe(true);
  });
});

describe('useLogCollapse unread count', () => {
  const entry = (n) => ({ kind: 'chat', text: `e${n}`, eventId: `$e${n}` });
  const logEntry = (log, n) => { log.unshift(entry(n)); bumpLogVersion(); };

  it('is 0 while the log is open', () => {
    const log = [entry(1)];
    mount(makeUi(true, log));
    act(() => logEntry(log, 2));
    expect(latest.unread).toBe(0);
  });

  it('counts entries newer than the one on top at fold time', () => {
    const log = [entry(1), entry(0)];
    mount(makeUi(true, log));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(latest.unread).toBe(0);
    act(() => logEntry(log, 2));
    act(() => logEntry(log, 3));
    expect(latest.unread).toBe(2);
  });

  it('settles the announced count 1500 ms after the last change', () => {
    vi.useFakeTimers();
    const log = [];
    mount(makeUi(true, log));
    act(() => { activeMapToolSignal.value = 'wall'; });
    act(() => logEntry(log, 1));
    expect(latest.unread).toBe(1);
    expect(latest.settledUnread).toBe(0);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(latest.settledUnread).toBe(1);
  });

  it('starts at 0 after the log is opened and folded again', () => {
    const log = [];
    mount(makeUi(true, log));
    act(() => { activeMapToolSignal.value = 'wall'; });
    act(() => logEntry(log, 1));
    act(() => showLog('wall'));
    act(() => { activeMapToolSignal.value = 'pointer'; });
    act(() => { activeMapToolSignal.value = 'light'; });
    expect(latest.collapsed).toBe(true);
    expect(latest.unread).toBe(0);
  });
});

describe('useLogCollapse focus', () => {
  it('moves to the strip when focus was inside the log as it folded', () => {
    mount(makeUi(true));
    /** @type {HTMLElement} */ (document.getElementById('inside')).focus();
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(document.activeElement).toBe(document.getElementById('strip'));
  });

  it('leaves focus alone when it was outside the log', () => {
    const outside = document.createElement('input');
    document.body.appendChild(outside);
    mount(makeUi(true));
    outside.focus();
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('moves into the log after Show log removes the focused button', () => {
    mount(makeUi(true));
    act(() => { activeMapToolSignal.value = 'wall'; });
    /** @type {HTMLElement} */ (document.getElementById('strip')).focus();
    act(() => showLog('wall'));
    expect(logCollapsedSignal.value).toBe(false);
    expect(document.activeElement).toBe(document.getElementById('content'));
  });
});
