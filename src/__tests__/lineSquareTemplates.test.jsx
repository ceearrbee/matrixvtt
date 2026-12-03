// Line and square templates are placed by dragging, like circle and cone,
// and share the one template button (circle, cone, line, square) plus
// their own shortcut keys.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent } from '@testing-library/preact';
import { buildTemplate } from '../map/input/tools.js';
import { MapStrip } from '../ui/MapStrip.jsx';
import { useKeyboardShortcuts } from '../ui/useKeyboardShortcuts.js';
import { tablePhaseSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

const mr = (activeTool) => ({ activeTool, state: { map: { id: 'map1', cell_px: 40 } }, drawColor: '#abcdef' });

describe('buildTemplate line and square', () => {
  it('builds a line from the drag start, as long as the drag and pointing along it', () => {
    const t = buildTemplate(mr('template-line'), { x: 80, y: 80 }, { x: 80, y: 280 });
    expect(t).toMatchObject({ shape: 'line', origin: { col: 2, row: 2 }, length: 5, width: 1, rotation: 90 });
  });

  it('builds a square centred on the drag start with the drag as its half side', () => {
    const t = buildTemplate(mr('template-square'), { x: 80, y: 80 }, { x: 160, y: 80 });
    expect(t).toMatchObject({ shape: 'square', origin: { col: 2, row: 2 }, radius: 2 });
  });
});

function HookHost({ ui }) {
  useKeyboardShortcuts(ui);
  return null;
}

function mkUi() {
  return {
    state: { isGM: () => true, canDraw: () => true, map: loadTestMap() },
    mapRenderer: { setTool: vi.fn() },
    setDrawTool: vi.fn(),
    toggleDebugMode: () => {},
  };
}

describe('line and square template controls', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.DRAWING;
  });
  afterEach(() => {
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  });

  it('offers circle, cone, line and square from the one template button', () => {
    const ui = mkUi();
    const { container } = render(h(MapStrip, { ui }));
    fireEvent.click(container.querySelector('.dtb-btn[data-tool^="template-"]'));
    const shapes = [...container.querySelectorAll('[data-template-shape]')].map((b) => b.dataset.templateShape);
    expect(shapes).toEqual(['template-circle', 'template-cone', 'template-line', 'template-square']);
  });

  it('binds B to the line template and S to the square template', () => {
    const ui = mkUi();
    render(h(HookHost, { ui }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', bubbles: true }));
    expect(ui.mapRenderer.setTool.mock.calls).toEqual([['template-line'], ['template-square']]);
  });
});
