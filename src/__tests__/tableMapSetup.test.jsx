/** Map building tools in the Table look: they wait in Add until the open map has one. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, within } from '@testing-library/preact';
import { MapSetup } from '../ui/table/MapSetup.jsx';
import { FogStrip } from '../ui/table/FogStrip.jsx';
import { ToolRail } from '../ui/table/ToolRail.jsx';
import { DrawToolbar } from '../ui/DrawToolbar.jsx';
import { activeMapIdSignal, fogSignal, wallsSignal, lightsSignal, pinsSignal } from '../state/signals.js';
import { activeMapToolSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { FOG_MODES, FOG_BRUSH_TOOLS } from '../utils/ui-constants.js';

const on = (map, id) => new Map([[id, { id, map_id: map }]]);

function mount({ fog = FOG_MODES.VISIBLE, walls = new Map(), lights = new Map(), fogOpen = false } = {}) {
  activeMapIdSignal.value = 'm-1';
  fogSignal.value = new Map([['m-1', { mode: fog, revealed: [] }]]);
  wallsSignal.value = walls;
  lightsSignal.value = lights;
  const ui = /** @type {any} */ ({
    state: { isGM: () => true, canDraw: () => true }, setDrawTool: vi.fn(), toggleFog: vi.fn(), beginTokenPlacement: vi.fn(), revealFogArea: vi.fn(),
  });
  const onFogOpen = vi.fn();
  const view = render(h(MapSetup, { ui, fogOpen, onFogOpen }));
  const rail = () => view.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
  const add = (name) => {
    fireEvent.click(view.getByRole('button', { name: 'Add to this map' }));
    const items = view.getAllByRole('menuitem').map((i) => i.textContent);
    if (name) fireEvent.click(view.getByRole('menuitem', { name }));
    return items;
  };
  return { ui, onFogOpen, rail, add, ...view };
}

afterEach(() => {
  cleanup();
  activeMapIdSignal.value = null; activeMapToolSignal.value = 'pointer'; activeToolGroupSignal.value = 'navigation';
  fogSignal.value = new Map(); wallsSignal.value = new Map(); lightsSignal.value = new Map(); pinsSignal.value = new Map();
});

describe('the rail', () => {
  it('holds only Add on a map without fog, walls or lights', () => {
    const { rail, add } = mount();
    expect(rail()).toEqual(['Add to this map']);
    expect(add()).toEqual(['Token', 'Fog', 'Wall or door', 'Light', 'Pin', 'Path between pins']);
  });

  it('gives each tool a button once the open map has one, and takes it out of Add', () => {
    const { rail, add } = mount({ fog: FOG_MODES.HIDDEN, walls: on('m-1', 'w'), lights: on('m-2', 'l') });
    expect(rail()).toEqual(['Fog', 'Wall tool (W)', 'Add to this map']);
    expect(add()).toEqual(['Token', 'Light', 'Pin', 'Path between pins']);
  });

  it('picks a tool from Add and keeps it on the rail while it is in use', () => {
    const { ui, rail, add } = mount();
    add('Light');
    expect(ui.setDrawTool).toHaveBeenCalledWith('light');
    expect(rail()).toContain('Light tool (O)');
  });

  it('puts the tool down on a second press', () => {
    const { ui, getByRole } = mount({ walls: on('m-1', 'w') });
    fireEvent.click(getByRole('button', { name: 'Wall tool (W)' }));
    fireEvent.click(getByRole('button', { name: 'Wall tool (W)' }));
    expect(ui.setDrawTool.mock.calls.map(([t]) => t)).toEqual(['wall', 'pointer']);
  });

  it('covers the map when Fog is added, and opens the fog controls', () => {
    const { ui, onFogOpen, add } = mount();
    add('Fog');
    expect(ui.toggleFog).toHaveBeenCalledTimes(1);
    expect(onFogOpen).toHaveBeenCalledWith(true);
  });

  it('places a token from Add', () => {
    const { ui, add } = mount();
    add('Token');
    expect(ui.beginTokenPlacement).toHaveBeenCalled();
  });
});

describe('the fog controls', () => {
  it('reveal a box and pick a brush', () => {
    const { ui } = mount({ fog: FOG_MODES.HIDDEN });
    const { getByRole } = render(h(FogStrip, { ui, onClose: vi.fn() }));
    fireEvent.click(getByRole('button', { name: 'Reveal box' }));
    expect(ui.revealFogArea).toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'Reveal brush' }));
    expect(ui.setDrawTool).toHaveBeenCalledWith(FOG_BRUSH_TOOLS.REVEAL);
    expect(activeMapToolSignal.value).toBe(FOG_BRUSH_TOOLS.REVEAL);
  });

  it('put the brush away when they close', () => {
    const { ui } = mount({ fog: FOG_MODES.HIDDEN });
    const onClose = vi.fn();
    const { getByRole } = render(h(FogStrip, { ui, onClose }));
    fireEvent.click(getByRole('button', { name: 'Hide brush' }));
    fireEvent.click(getByRole('button', { name: 'Close fog controls' }));
    expect(activeMapToolSignal.value).toBe('pointer');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('closing the fog controls', () => {
  it('moves focus to the Fog button, since the strip that held it is gone', () => {
    const rail = mount({ fog: FOG_MODES.HIDDEN, fogOpen: true });
    const strip = render(h(FogStrip, { ui: rail.ui, onClose: vi.fn() }));
    const close = within(strip.container).getByRole('button', { name: 'Close fog controls' });
    close.focus();
    fireEvent.click(close);
    expect(document.activeElement).toBe(within(rail.container).getByRole('button', { name: 'Fog' }));
  });
});

describe('closing the fog controls on a phone', () => {
  it('moves focus to the map tools button, since the rail with Fog is closed', () => {
    activeMapIdSignal.value = 'm-1';
    fogSignal.value = new Map([['m-1', { mode: FOG_MODES.HIDDEN, revealed: [] }]]);
    const ui = /** @type {any} */ ({ state: { isGM: () => true, canDraw: () => true }, setDrawTool: vi.fn() });
    const rail = render(h(ToolRail, { ui, isGM: true, phone: true, fogOpen: true, onFogOpen: vi.fn() }));
    const strip = render(h(FogStrip, { ui, phone: true, onClose: vi.fn() }));
    const close = within(strip.container).getByRole('button', { name: 'Close fog controls' });
    close.focus();
    fireEvent.click(close);
    expect(document.activeElement).toBe(within(rail.container).getByRole('button', { name: 'Map tools' }));
  });
});

describe('DrawToolbar', () => {
  const toolbar = (props, { isGM = true, canDraw = true } = {}) => {
    const ui = /** @type {any} */ ({ state: { isGM: () => isGM, canDraw: () => canDraw }, setDrawTool: vi.fn() });
    return { ui, ...render(h(DrawToolbar, { ui, ...props })) };
  };
  const names = (view) => view.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
  const CLOSED = ['Select/Move tool (V)', 'Measure tool (M)', 'Ping tool (G)', 'Player view', 'Draw', 'More map actions'];

  it('keeps its tabs in Classic', () => {
    const view = toolbar({});
    expect(view.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Nav', 'Draw', 'Map setup']);
  });

  it('is one list without tabs where the shell places the setup tools itself', () => {
    const view = toolbar({ setup: false });
    expect(view.queryAllByRole('tab')).toEqual([]);
    expect(names(view)).toEqual(CLOSED);
  });

  it('opens the drawing tools under Draw, and puts the pencil down when they close', () => {
    const view = toolbar({ setup: false });
    const draw = view.getByRole('button', { name: 'Draw' });
    expect(draw.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(draw);
    expect(draw.getAttribute('aria-pressed')).toBe('true');
    expect(names(view).slice(0, 6)).toEqual([...CLOSED.slice(0, 5), 'Pencil tool (P)']);
    fireEvent.click(view.getByRole('button', { name: 'Pencil tool (P)' }));
    fireEvent.click(draw);
    expect(view.ui.setDrawTool.mock.calls.map(([t]) => t)).toEqual(['pencil', 'pointer']);
    expect(activeMapToolSignal.value).toBe('pointer');
    expect(names(view)).toEqual(CLOSED);
  });

  it('leaves Draw out for a player who may not draw', () => {
    const view = toolbar({ setup: false }, { isGM: false, canDraw: false });
    expect(names(view)).toEqual(CLOSED.filter((n) => n !== 'Draw' && n !== 'Player view'));
  });
});
