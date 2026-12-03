import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { MapStrip } from '../ui/MapStrip.jsx';
import { tablePhaseSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

vi.mock('../map-renderer.js', () => ({
  MapRenderer: class {
    constructor() {}
    render() {}
    destroy() {}
  }
}));

beforeEach(() => {
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
  activeToolGroupSignal.value = TOOL_GROUPS.DRAWING;
});
afterEach(() => {
  cleanup();
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
  activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
});

function makeUI(extra = {}) {
  return {
    state: {
      tokens: new Map(),
      drawings: [],
      map: loadTestMap(),
      activeMapId: 'm-1',
      isGM: () => true,
    },
    shouldShowMapHelp: () => false,
    dismissMapHelp: () => {},
    setDrawTool: () => {},
    setDrawColor: () => {},
    setDrawWidth: () => {},
    pingLocation: () => {},
    clearDrawings: () => {},
    zoomIn: () => {},
    zoomOut: () => {},
    undoDrawing: vi.fn().mockResolvedValue(undefined),
    redoDrawing: vi.fn().mockResolvedValue(undefined),
    ...extra,
  };
}

describe('drawing toolbar undo/redo menu items', () => {
  // Undo and redo sit in the More menu in every group.
  const openMore = (container) => fireEvent.click(container.querySelector('[data-map-more]'));

  it('renders undo and redo items with plain labels and shortcut tooltips', () => {
    const { container } = render(h(MapStrip, { ui: makeUI() }));
    openMore(container);
    const undo = container.querySelector('[data-action="undo-drawing"]');
    const redo = container.querySelector('[data-action="redo-drawing"]');
    expect(undo).toBeTruthy();
    expect(redo).toBeTruthy();
    expect(undo.textContent).toMatch(/^Undo/);
    expect(undo.getAttribute('title')).toMatch(/\(Ctrl\+Z\)$/);
    expect(redo.textContent).toMatch(/^Redo/);
    expect(redo.getAttribute('title')).toMatch(/\(Ctrl\+Y\)$/);
  });

  it('undo item click calls ui.undoDrawing()', async () => {
    const ui = makeUI();
    const { container } = render(h(MapStrip, { ui }));
    openMore(container);
    fireEvent.click(container.querySelector('[data-action="undo-drawing"]'));
    await Promise.resolve();
    expect(ui.undoDrawing).toHaveBeenCalledTimes(1);
  });

  it('redo item click calls ui.redoDrawing()', async () => {
    const ui = makeUI();
    const { container } = render(h(MapStrip, { ui }));
    openMore(container);
    fireEvent.click(container.querySelector('[data-action="redo-drawing"]'));
    await Promise.resolve();
    expect(ui.redoDrawing).toHaveBeenCalledTimes(1);
  });
});
