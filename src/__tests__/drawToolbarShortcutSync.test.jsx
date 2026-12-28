import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import { cleanup } from '@testing-library/preact';
import { act } from 'preact/test-utils';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DrawToolbar } from '../ui/DrawToolbar.jsx';
import { useKeyboardShortcuts } from '../ui/useKeyboardShortcuts.js';
import {
  activeMapToolSignal,
  activeToolGroupSignal,
  tablePhaseSignal,
} from '../state/ui-signals.js';
import { TOOL_GROUPS, UI_MODES } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

function HookHost({ ui }) {
  useKeyboardShortcuts(ui);
  return null;
}

function makeUi({ isGM = true } = {}) {
  const mr = {
    activeTool: 'pointer',
    setTool: vi.fn((t) => { mr.activeTool = t; }),
    fitToViewport: vi.fn(),
  };
  return {
    state: {
      isGM: () => isGM,
      canDraw: () => true,
      map: loadTestMap(),
    },
    mapRenderer: mr,
    setDrawTool: (t) => mr.setTool(t),
    setDrawColor: vi.fn(),
    setDrawWidth: vi.fn(),
    undoDrawing: vi.fn(),
    redoDrawing: vi.fn(),
    clearDrawings: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
  };
}

function pressKey(key) {
  window.dispatchEvent(new KeyboardEvent('keydown', {
    key,
    code: `Key${key.toUpperCase()}`,
    bubbles: true,
    cancelable: true,
  }));
}

describe('5D: DrawToolbar active highlight synced with keyboard shortcuts', () => {
  let host;

  beforeEach(() => {
    localStorage.clear();
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  afterEach(() => {
    cleanup();
    render(null, host);
    host.remove();
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  });

  it('Escape puts the tool away', () => {
    const ui = makeUi({ isGM: true });
    act(() => { render(h(HookHost, { ui }), host); });
    pressKey('m');
    expect(activeMapToolSignal.value).toBe('measure');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    expect(activeMapToolSignal.value).toBe('pointer');
    expect(ui.mapRenderer.activeTool).toBe('pointer');
  });

  it('switches tool group and updates active highlight on keyboard shortcuts', () => {
    const ui = makeUi({ isGM: true });
    act(() => {
      render(h('div', null, [h(HookHost, { ui }), h(DrawToolbar, { ui })]), host);
    });

    expect(host.querySelector('[data-tool="pointer"]')?.className).toContain('dtb-btn--active');

    // Press 'p' (Pencil in Draw group) while currently on Nav group
    act(() => { pressKey('p'); });
    expect(activeToolGroupSignal.value).toBe(TOOL_GROUPS.DRAWING);
    expect(host.querySelector('[data-tool="pencil"]')?.className).toContain('dtb-btn--active');

    // Press 'e' (Erase in Draw group)
    act(() => { pressKey('e'); });
    expect(host.querySelector('[data-tool="erase"]')?.className).toContain('dtb-btn--active');
    expect(host.querySelector('[data-tool="pencil"]')?.className).not.toContain('dtb-btn--active');

    // Press 'k' (Cone template in Draw group)
    act(() => { pressKey('k'); });
    expect(host.querySelector('[data-tool^="template-"]')?.className).toContain('dtb-btn--active');

    // Press 'w' (Wall in GM/Scene group)
    act(() => { pressKey('w'); });
    expect(activeToolGroupSignal.value).toBe(TOOL_GROUPS.GM);
    expect(host.querySelector('[data-tool="wall"]')?.className).toContain('dtb-btn--active');

    // Press 'm' (Measure in Nav group)
    act(() => { pressKey('m'); });
    expect(activeToolGroupSignal.value).toBe(TOOL_GROUPS.NAVIGATION);
    expect(host.querySelector('[data-tool="measure"]')?.className).toContain('dtb-btn--active');
  });

  it('keeps DrawToolbar.jsx under 300 lines', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/DrawToolbar.jsx'), 'utf8');
    expect(src.split('\n').length).toBeLessThanOrEqual(300);
  });

  it('renders a Fit to screen menu item wired to ui.mapRenderer.fitToViewport()', () => {
    const ui = makeUi({ isGM: true });
    act(() => {
      render(h(DrawToolbar, { ui }), host);
    });
    act(() => { host.querySelector('[data-map-more]').click(); });
    const fitBtn = host.querySelector('#zoom-fit');
    expect(fitBtn).not.toBeNull();
    expect(fitBtn.getAttribute('role')).toBe('menuitem');
    expect(fitBtn.textContent).toBe('Fit to screen');
    fitBtn.click();
    expect(ui.mapRenderer.fitToViewport).toHaveBeenCalledTimes(1);
  });
});
