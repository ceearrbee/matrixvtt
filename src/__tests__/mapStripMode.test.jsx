/**
 * MapStrip drawing toolbar - group-driven contextual behavior.
 *
 *   - Combat:    locked to Navigation (pointer + measure); group tabs
 *                aria-disabled and clicks no-op.
 *   - Narrative: toolbar present and unlocked, defaulting to the Navigation
 *                group; drawing/wall tools surface when the user switches
 *                groups. The map shares the column with chat.
 *   - GM:        group tabs unlocked; the GM can switch Nav / Draw / Map
 *                setup in any phase.
 *
 * The point of progressive disclosure is that only the *active group's*
 * tools render at any time - no more "everything on screen at once."
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { MapStrip } from '../ui/MapStrip.jsx';
import { tablePhaseSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { activeMapIdSignal, mapsSignal, tokensSignal } from '../state/signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';

// The toolbar acts on a map, and only renders when there is one, so
// every fixture here loads one.
const MAP = { id: 'm-1', name: 'Crypt', width_cells: 20, height_cells: 20, cell_px: 40 };

function mkUi({ isGM = false } = {}) {
  activeMapIdSignal.value = MAP.id;
  mapsSignal.value = new Map([[MAP.id, MAP]]);
  tokensSignal.value = new Map();
  return /** @type {any} */ ({
    state: { isGM: () => isGM, map: MAP, maps: mapsSignal.value, tokens: new Map() },
    pingLocation: () => {},
    setDrawTool: () => {},
    setDrawColor: () => {},
    setDrawWidth: () => {},
    undoDrawing: () => {},
    redoDrawing: () => {},
    clearDrawings: () => {},
    dismissMapHelp: () => {},
  });
}

function toolIds(container) {
  return Array.from(container.querySelectorAll('[data-tool]'))
    .map((b) => b.getAttribute('data-tool'));
}

beforeEach(() => {
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
  activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
});
afterEach(() => {
  cleanup();
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
  activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  activeMapIdSignal.value = null;
  mapsSignal.value = new Map();
});

describe('MapStrip toolbar - contextual groups', () => {
  it('narrative mode shows the toolbar, defaulting to Navigation', () => {
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    const { container } = render(h(MapStrip, { ui: mkUi() }));
    expect(container.querySelector('.draw-toolbar')).not.toBeNull();
    const ids = toolIds(container);
    expect(ids).toContain('pointer');
    expect(ids).toContain('measure');
    // Not locked: group tabs are switchable (unlike Combat).
    const navTab = container.querySelector(`[data-tool-group="${TOOL_GROUPS.NAVIGATION}"]`);
    expect(navTab.getAttribute('aria-disabled')).toBe('false');
  });

  it('combat mode allows drawing group and surfaces navigation by default', () => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    const { container } = render(h(MapStrip, { ui: mkUi() }));
    const ids = toolIds(container);
    expect(ids).toContain('pointer');
    expect(ids).toContain('measure');
    // Navigation and Drawing tabs are unlocked in Combat.
    const navTab = container.querySelector(`[data-tool-group="${TOOL_GROUPS.NAVIGATION}"]`);
    expect(navTab.getAttribute('aria-disabled')).toBe('false');
    const drawTab = container.querySelector(`[data-tool-group="${TOOL_GROUPS.DRAWING}"]`);
    expect(drawTab.getAttribute('aria-disabled')).toBe('false');
  });

  it('Prep mode: switching to the Drawing group surfaces pencil / line / rect / circle', () => {
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    const { container } = render(h(MapStrip, { ui: mkUi({ isGM: true }) }));
    // Default group is Navigation, so drawing tools are hidden.
    expect(toolIds(container)).not.toContain('pencil');
    fireEvent.click(container.querySelector(`[data-tool-group="${TOOL_GROUPS.DRAWING}"]`));
    const ids = toolIds(container);
    for (const id of ['pencil', 'line', 'rect', 'circle']) {
      expect(ids).toContain(id);
    }
  });

  it('Prep mode: switching to the GM group reveals the wall tool for GMs', () => {
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    const { container } = render(h(MapStrip, { ui: mkUi({ isGM: true }) }));
    fireEvent.click(container.querySelector(`[data-tool-group="${TOOL_GROUPS.GM}"]`));
    const ids = toolIds(container);
    expect(ids).toContain('wall');
  });

  it('non-GMs never see the GM group tab', () => {
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    const { container } = render(h(MapStrip, { ui: mkUi({ isGM: false }) }));
    expect(container.querySelector(`[data-tool-group="${TOOL_GROUPS.GM}"]`)).toBeNull();
  });
});

describe('MapStrip bare, as the Table look mounts it', () => {
  it('leaves out the toolbar and the collapse control, and ignores a stored collapse', () => {
    const ui = mkUi();
    ui.widgetManager = { userId: '@me:m', roomId: '!r:m' };
    const { container, unmount } = render(h(MapStrip, { ui }));
    fireEvent.click(container.querySelector('.map-strip__collapse'));
    expect(container.querySelector('.map-strip--collapsed')).not.toBeNull();
    unmount();

    const bare = render(h(MapStrip, { ui, bare: true })).container;
    expect(bare.querySelector('.map-strip')).not.toBeNull();
    expect(bare.querySelector('.map-strip--collapsed')).toBeNull();
    expect(bare.querySelector('.map-strip__collapse')).toBeNull();
    expect(bare.querySelector('.draw-toolbar')).toBeNull();
  });
});
