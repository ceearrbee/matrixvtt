import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import { fireEvent, cleanup } from '@testing-library/preact';
import { act } from 'preact/test-utils';
import { MapStrip } from '../ui/MapStrip.jsx';
import { attachMapControls } from '../ui/map-controls-wiring.js';
import { attachMapActions } from '../map/map-actions-wiring.js';
import { beginItemDrop } from '../ui/tables/loot-actions.js';
import { useKeyboardShortcuts } from '../ui/useKeyboardShortcuts.js';
import { pendingPlacementSignal } from '../state/signals.js';
import { tablePhaseSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

function HookHost({ ui }) {
  useKeyboardShortcuts(ui);
  return null;
}

function makeUi({ isGM = true } = {}) {
  const mr = {
    activeTool: 'pencil',
    _pingMode: false,
    _facingModeTokenId: null,
    areaSelectionMode: null,
    areaSelectionStart: null,
    areaSelectionCurrent: null,
    state: {
      isGM: () => isGM,
      map: loadTestMap(),
      tokens: new Map([['t1', { id: 't1', name: 'Goblin' }]]),
    },
    setTool: vi.fn((t) => { mr.activeTool = t; }),
    cancelAreaSelection: vi.fn(() => {
      mr.areaSelectionMode = mr.areaSelectionStart = mr.areaSelectionCurrent = null;
    }),
    render: vi.fn(),
    _toast: vi.fn(),
  };
  attachMapActions(mr);
  const ui = {
    state: mr.state,
    mapRenderer: mr,
    _toast: vi.fn(),
    widgetManager: { userId: '@gm:hs', roomId: '!r:hs' },
  };
  attachMapControls(ui);
  return { ui, mr };
}

describe('5C: one-shot map modes HUD banner and Escape cancel', () => {
  let host;

  beforeEach(() => {
    pendingPlacementSignal.value = null;
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  afterEach(() => {
    cleanup();
    render(null, host);
    host.remove();
    pendingPlacementSignal.value = null;
  });

  it('shows prompt banner with Cancel for token placement, item drop, ping, facing, and fog area', () => {
    const { ui } = makeUi();
    act(() => { render(h(MapStrip, { ui }), host); });
    const mr = ui.mapRenderer;
    const setToolSpy = vi.spyOn(mr, 'setTool');
    expect(host.querySelector('.map-mode-banner')).toBeNull();

    act(() => { mr.setTool('pencil'); ui.beginTokenPlacement(); });
    expect(host.querySelector('.map-mode-banner')?.textContent).toContain('Click map to place token');

    act(() => { fireEvent.click(host.querySelector('.map-mode-banner button')); });
    expect(pendingPlacementSignal.value).toBeNull();
    expect(host.querySelector('.map-mode-banner')).toBeNull();
    expect(setToolSpy).toHaveBeenCalledWith('pointer');
    expect(mr.activeTool).toBe('pointer');

    act(() => { beginItemDrop(ui, 'itm-1'); });
    expect(host.querySelector('.map-mode-banner')?.textContent).toContain('Click map to drop item');
    act(() => { fireEvent.click(host.querySelector('.map-mode-banner button')); });
    expect(pendingPlacementSignal.value).toBeNull();

    act(() => { ui.pingLocation(); });
    expect(host.querySelector('.map-mode-banner')?.textContent).toContain('Click map to ping');
    act(() => { fireEvent.click(host.querySelector('.map-mode-banner button')); });
    expect(mr._pingMode).toBe(false);

    act(() => { mr._startFacingMode('t1'); });
    expect(host.querySelector('.map-mode-banner')?.textContent).toContain('Click direction to set facing');
    act(() => { fireEvent.click(host.querySelector('.map-mode-banner button')); });
    expect(mr._facingModeTokenId).toBeNull();

    act(() => { mr.startAreaSelection('reveal'); });
    expect(host.querySelector('.map-mode-banner')?.textContent).toContain('Drag, or tap two corners, to reveal fog');
    act(() => { fireEvent.click(host.querySelector('.map-mode-banner button')); });
    expect(mr.areaSelectionMode).toBeNull();
  });

  it('Escape in setupKeyboard and useKeyboardShortcuts cancels active one-shot mode and restores pointer', () => {
    const { ui } = makeUi();
    act(() => { render(h('div', null, [h(HookHost, { ui }), h(MapStrip, { ui })]), host); });
    const mr = ui.mapRenderer;
    const setToolSpy = vi.spyOn(mr, 'setTool');

    act(() => { mr.setTool('wall'); mr._startFacingMode('t1'); });
    expect(host.querySelector('.map-mode-banner')).not.toBeNull();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    });
    expect(mr._facingModeTokenId).toBeNull();
    expect(host.querySelector('.map-mode-banner')).toBeNull();
    expect(setToolSpy).toHaveBeenCalledWith('pointer');
    expect(mr.activeTool).toBe('pointer');

    setToolSpy.mockClear();
    act(() => { mr.setTool('measure'); ui.pingLocation(); });
    expect(host.querySelector('.map-mode-banner')).not.toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    });
    expect(mr._pingMode).toBe(false);
    expect(host.querySelector('.map-mode-banner')).toBeNull();
    expect(setToolSpy).toHaveBeenCalledWith('pointer');
    expect(mr.activeTool).toBe('pointer');
  });
});
