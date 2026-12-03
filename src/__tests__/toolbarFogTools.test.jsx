/**
 * Every fog action sits in the Scene group of the toolbar. The GM tab
 * has no fog tab; the palette repeats the toggle and reveal/hide all.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/preact';
import { h } from 'preact';
import { DrawToolbar } from '../ui/DrawToolbar.jsx';
import {
  activeToolGroupSignal, activeMapToolSignal, fogBrushSizeSignal, toolbarLabelsSignal,
} from '../state/ui-signals.js';
import { fogSignal, activeMapIdSignal } from '../state/signals.js';
import { TOOL_GROUPS } from '../utils/constants.js';
import { FOG_MODES, FOG_BRUSH_TOOLS } from '../utils/ui-constants.js';

const makeUi = () => ({
  state: { isGM: () => true, canDraw: () => true },
  widgetManager: { userId: '@me:m', roomId: '!r:m' },
  toggleFog: vi.fn(), revealAllFog: vi.fn(), hideAllFog: vi.fn(),
  revealFogArea: vi.fn(), hideFogArea: vi.fn(), setDrawTool: vi.fn(), beginTokenPlacement: vi.fn(),
});

beforeEach(() => {
  activeToolGroupSignal.value = TOOL_GROUPS.GM;
  activeMapToolSignal.value = 'pointer';
  fogBrushSizeSignal.value = 2;
  toolbarLabelsSignal.value = 'off';
  activeMapIdSignal.value = 'm1';
  fogSignal.value = new Map([['m1', { mode: FOG_MODES.HIDDEN, revealed: [] }]]);
});
afterEach(() => {
  activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  activeMapToolSignal.value = 'pointer';
  toolbarLabelsSignal.value = 'auto';
  activeMapIdSignal.value = null;
  fogSignal.value = new Map();
});

const action = (c, id) => c.querySelector(`[data-scene-action="${id}"]`);

describe('Scene group fog tools', () => {
  it('holds fog on or off, both rectangle tools, both brushes and reveal or hide all', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    for (const id of ['toggle-fog', 'reveal-fog', 'hide-fog', 'brush-reveal', 'brush-hide', 'reveal-all-fog', 'hide-all-fog']) {
      expect(action(container, id), id).not.toBeNull();
    }
  });

  it('wires each button to its action', () => {
    const ui = makeUi();
    const { container } = render(h(DrawToolbar, { ui }));
    fireEvent.click(action(container, 'toggle-fog'));
    fireEvent.click(action(container, 'reveal-fog'));
    fireEvent.click(action(container, 'hide-fog'));
    fireEvent.click(action(container, 'reveal-all-fog'));
    fireEvent.click(action(container, 'hide-all-fog'));
    expect(ui.toggleFog).toHaveBeenCalled();
    expect(ui.revealFogArea).toHaveBeenCalled();
    expect(ui.hideFogArea).toHaveBeenCalled();
    expect(ui.revealAllFog).toHaveBeenCalled();
    expect(ui.hideAllFog).toHaveBeenCalled();
  });

  it('shows whether fog is on with aria-pressed', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    expect(action(container, 'toggle-fog').getAttribute('aria-pressed')).toBe('true');
    act(() => { fogSignal.value = new Map([['m1', { mode: FOG_MODES.VISIBLE, revealed: [] }]]); });
    expect(action(container, 'toggle-fog').getAttribute('aria-pressed')).toBe('false');
  });

  it('selects the reveal and hide brushes as map tools', () => {
    const ui = makeUi();
    const { container } = render(h(DrawToolbar, { ui }));
    fireEvent.click(action(container, 'brush-reveal'));
    expect(ui.setDrawTool).toHaveBeenLastCalledWith(FOG_BRUSH_TOOLS.REVEAL);
    fireEvent.click(action(container, 'brush-hide'));
    expect(ui.setDrawTool).toHaveBeenLastCalledWith(FOG_BRUSH_TOOLS.HIDE);
  });

  it('marks the brush in use as active', () => {
    activeMapToolSignal.value = FOG_BRUSH_TOOLS.HIDE;
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    expect(action(container, 'brush-hide').className).toContain('dtb-btn--active');
    expect(action(container, 'brush-reveal').className).not.toContain('dtb-btn--active');
  });

  it('has a labelled brush size control that sets the brush', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    const size = container.querySelector('#fog-brush-size');
    expect(size.getAttribute('aria-label')).toBe('Brush size');
    expect(size.value).toBe('2');
    size.value = '5';
    size.dispatchEvent(new Event('change', { bubbles: true }));
    expect(fogBrushSizeSignal.value).toBe(5);
  });

  it('gives every fog button a name and a tooltip', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    for (const btn of container.querySelectorAll('.dtb-btn[data-scene-action]')) {
      expect(btn.getAttribute('aria-label'), btn.dataset.sceneAction).toBeTruthy();
      expect(btn.getAttribute('data-tooltip'), btn.dataset.sceneAction).toBeTruthy();
    }
  });
});
