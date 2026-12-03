/**
 * The log collapses to a strip while the GM works on the map itself.
 *
 * `shouldCollapseLog` is the whole decision: GM only, a scene-edit or
 * fog tool, and no "Show log" press on that tool. The signals below
 * hold the result and the press.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  logCollapsedSignal, logOverrideToolSignal, resetUiSignals,
} from '../state/ui-signals.js';
import {
  shouldCollapseLog, activeLogTool, syncLogCollapse, showLog, shouldFocusStrip, unreadSince,
} from '../ui/log-collapse.js';

beforeEach(() => resetUiSignals());

describe('shouldCollapseLog', () => {
  it.each(['wall', 'light', 'pin', 'fog-reveal', 'fog-hide'])(
    'collapses for the GM on %s', (tool) => {
      expect(shouldCollapseLog(tool, true, false)).toBe(true);
    },
  );

  it.each(['pointer', 'measure', 'pencil', 'rect', 'erase', 'template-cone', null, undefined])(
    'stays open for the GM on %s', (tool) => {
      expect(shouldCollapseLog(tool, true, false)).toBe(false);
    },
  );

  it('stays open for a player on an edit tool', () => {
    expect(shouldCollapseLog('wall', false, false)).toBe(false);
  });

  it('stays open when the GM pressed Show log', () => {
    expect(shouldCollapseLog('wall', true, true)).toBe(false);
  });
});

describe('activeLogTool', () => {
  it('returns the map tool when no one-shot mode is armed', () => {
    expect(activeLogTool('wall', null)).toBe('wall');
  });

  it('maps the reveal and hide area modes to fog tools', () => {
    expect(activeLogTool('pointer', { kind: 'area', mode: 'reveal' })).toBe('fog-reveal');
    expect(activeLogTool('pointer', { kind: 'area', mode: 'hide' })).toBe('fog-hide');
  });

  it('ignores select, ping and facing modes', () => {
    expect(activeLogTool('pointer', { kind: 'area', mode: 'select' })).toBe('pointer');
    expect(activeLogTool('pointer', { kind: 'ping' })).toBe('pointer');
    expect(activeLogTool('wall', { kind: 'facing', tokenId: 't1' })).toBe('wall');
  });
});

describe('syncLogCollapse and showLog', () => {
  it('collapses on an edit tool and restores on a non-edit tool', () => {
    syncLogCollapse('wall', true);
    expect(logCollapsedSignal.value).toBe(true);
    syncLogCollapse('pointer', true);
    expect(logCollapsedSignal.value).toBe(false);
  });

  it('never collapses for a player', () => {
    syncLogCollapse('wall', false);
    expect(logCollapsedSignal.value).toBe(false);
  });

  it('showLog opens the log and keeps it open while the tool stays', () => {
    syncLogCollapse('wall', true);
    showLog('wall');
    expect(logCollapsedSignal.value).toBe(false);
    syncLogCollapse('wall', true);
    expect(logCollapsedSignal.value).toBe(false);
  });

  it('a tool change ends the override', () => {
    syncLogCollapse('wall', true);
    showLog('wall');
    syncLogCollapse('light', true);
    expect(logOverrideToolSignal.value).toBeNull();
    expect(logCollapsedSignal.value).toBe(true);
  });

  it('returning to the overridden tool collapses again', () => {
    syncLogCollapse('wall', true);
    showLog('wall');
    syncLogCollapse('pointer', true);
    syncLogCollapse('wall', true);
    expect(logCollapsedSignal.value).toBe(true);
  });

  it('resetUiSignals clears both signals', () => {
    syncLogCollapse('wall', true);
    showLog('wall');
    syncLogCollapse('wall', true);
    logCollapsedSignal.value = true;
    resetUiSignals();
    expect(logCollapsedSignal.value).toBe(false);
    expect(logOverrideToolSignal.value).toBeNull();
  });
});

describe('shouldFocusStrip', () => {
  it('moves focus on collapse when focus was inside the log', () => {
    expect(shouldFocusStrip(false, true, true)).toBe(true);
  });

  it('leaves focus alone on collapse when focus was elsewhere', () => {
    expect(shouldFocusStrip(false, true, false)).toBe(false);
  });

  it('does nothing without a collapse transition', () => {
    expect(shouldFocusStrip(true, true, true)).toBe(false);
    expect(shouldFocusStrip(false, false, true)).toBe(false);
    expect(shouldFocusStrip(true, false, true)).toBe(false);
  });
});

describe('unreadSince', () => {
  const entry = (n) => ({ text: `e${n}` });

  it('counts the entries newer than the one that was newest at fold time', () => {
    const [a, b, c, d] = [entry(1), entry(2), entry(3), entry(4)];
    expect(unreadSince([d, c, b, a], b)).toBe(2);
    expect(unreadSince([b, a], b)).toBe(0);
  });

  it('counts every entry when the log was empty at fold time', () => {
    expect(unreadSince([entry(1), entry(2)], null)).toBe(2);
    expect(unreadSince([], null)).toBe(0);
  });

  it('counts every entry when the anchor was trimmed off the end', () => {
    expect(unreadSince([entry(2), entry(3)], entry(1))).toBe(2);
  });

  it('does not count older entries loaded behind the anchor', () => {
    const anchor = entry(5);
    expect(unreadSince([anchor, entry(1), entry(2)], anchor)).toBe(0);
  });
});
