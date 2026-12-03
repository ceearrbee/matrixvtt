// With player drawing off, a player gets no Draw tab and the drawing
// shortcut keys do nothing; the GM settings carry the switch.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { h } from 'preact';
import { render } from '@testing-library/preact';
import { MapStrip } from '../ui/MapStrip.jsx';
import { CampaignSettings } from '../ui/settings/GMSettings.jsx';
import { useKeyboardShortcuts } from '../ui/useKeyboardShortcuts.js';
import { tablePhaseSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

function mkUi({ canDraw }) {
  return {
    state: { isGM: () => false, canDraw: () => canDraw, map: loadTestMap() },
    mapRenderer: { setTool: vi.fn() },
    pingLocation: () => {}, setDrawTool: () => {}, setDrawColor: () => {}, setDrawWidth: () => {},
    undoDrawing: () => {}, redoDrawing: () => {}, clearDrawings: () => {}, dismissMapHelp: () => {},
    toggleDebugMode: () => {},
  };
}

function HookHost({ ui }) {
  useKeyboardShortcuts(ui);
  return null;
}

const drawTab = (container) => container.querySelector(`[data-tool-group="${TOOL_GROUPS.DRAWING}"]`);

describe('player drawing controls', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  });

  it('shows the Draw tab only while the player may draw', () => {
    expect(drawTab(render(h(MapStrip, { ui: mkUi({ canDraw: true }) })).container)).not.toBeNull();
    document.body.innerHTML = '';
    expect(drawTab(render(h(MapStrip, { ui: mkUi({ canDraw: false }) })).container)).toBeNull();
  });

  it('ignores drawing keys while player drawing is off', () => {
    const ui = mkUi({ canDraw: false });
    const { unmount } = render(h(HookHost, { ui }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true }));
    expect(ui.mapRenderer.setTool.mock.calls).toEqual([['measure']]);
    unmount();
  });

  it('offers the GM a players can draw switch, on by default', () => {
    const refs = new Proxy({}, { get: (t, k) => (t[k] ??= { current: null }) });
    const ui = { state: { settings: { name: 'S', gm_user_ids: [], grid_px: 40 } }, exportState: () => {} };
    const { container } = render(h(CampaignSettings, { ui, refs }));
    expect(container.querySelector('#settings-players-can-draw').checked).toBe(true);
  });
});
