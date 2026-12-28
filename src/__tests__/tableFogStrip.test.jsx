/** The fog controls over the map in the Table look. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, within } from '@testing-library/preact';
import { FogStrip } from '../ui/table/FogStrip.jsx';
import { DrawToolbar } from '../ui/DrawToolbar.jsx';
import { activeMapIdSignal, fogSignal } from '../state/signals.js';
import { activeMapToolSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { FOG_MODES, FOG_BRUSH_TOOLS } from '../utils/ui-constants.js';

function mountUi() {
  activeMapIdSignal.value = 'm-1';
  fogSignal.value = new Map([['m-1', { mode: FOG_MODES.HIDDEN, revealed: [] }]]);
  return /** @type {any} */ ({ state: { isGM: () => true, canDraw: () => true }, setDrawTool: vi.fn(), toggleFog: vi.fn(), revealFogArea: vi.fn() });
}

afterEach(() => {
  cleanup();
  activeMapIdSignal.value = null; activeMapToolSignal.value = 'pointer'; activeToolGroupSignal.value = 'navigation';
  fogSignal.value = new Map();
});

describe('the fog controls', () => {
  it('reveal a box and pick a brush', () => {
    const ui = mountUi();
    const { getByRole } = render(h(FogStrip, { ui, onClose: vi.fn() }));
    fireEvent.click(getByRole('button', { name: 'Reveal box' }));
    expect(ui.revealFogArea).toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'Reveal brush' }));
    expect(ui.setDrawTool).toHaveBeenCalledWith(FOG_BRUSH_TOOLS.REVEAL);
    expect(activeMapToolSignal.value).toBe(FOG_BRUSH_TOOLS.REVEAL);
  });

  it('put the brush away when they close', () => {
    const ui = mountUi();
    const onClose = vi.fn();
    const { getByRole } = render(h(FogStrip, { ui, onClose }));
    fireEvent.click(getByRole('button', { name: 'Hide brush' }));
    fireEvent.click(getByRole('button', { name: 'Close fog controls' }));
    expect(activeMapToolSignal.value).toBe('pointer');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('closing the fog controls', () => {
  it.each([['Map tools', 'map-tools', false], ['Things on a phone', 'things', true]])('moves focus to %s, since the strip that held it is gone and its tray is closed', (_name, anchor, phone) => {
    const ui = mountUi();
    const tools = document.createElement('button');
    tools.dataset.tour = anchor;
    document.body.append(tools);
    const strip = render(h(FogStrip, { ui, phone, onClose: vi.fn() }));
    const close = within(strip.container).getByRole('button', { name: 'Close fog controls' });
    close.focus();
    fireEvent.click(close);
    expect(document.activeElement).toBe(tools);
    tools.remove();
  });
});

describe('DrawToolbar', () => {
  const toolbar = (props, { isGM = true, canDraw = true } = {}) => {
    const ui = /** @type {any} */ ({ state: { isGM: () => isGM, canDraw: () => canDraw }, setDrawTool: vi.fn() });
    return { ui, ...render(h(DrawToolbar, { ui, ...props })) };
  };
  it('keeps its tabs in Classic', () => {
    const view = toolbar({});
    expect(view.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Nav', 'Draw', 'Map setup']);
  });
});
