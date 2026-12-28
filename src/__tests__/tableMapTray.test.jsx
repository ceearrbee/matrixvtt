/** The map tools in the Table look: one tray with every tool, colour and command in its own place. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { MapTray } from '../ui/table/MapTray.jsx';
import { PLACES, TRAY_GROUPS, placeStyle } from '../ui/table/map-tray.js';
import { activeMapIdSignal, fogSignal } from '../state/signals.js';
import { activeMapToolSignal, viewAsPlayerSignal } from '../state/ui-signals.js';
import { DRAW_COLORS, FOG_MODES, MAP_COLORS } from '../utils/ui-constants.js';

function mount({ isGM = true, canDraw = true, fog = FOG_MODES.VISIBLE, fogOpen = false, drawColor = MAP_COLORS.DRAW_DEFAULT, drawWidth = 3 } = {}) {
  activeMapIdSignal.value = 'm-1';
  fogSignal.value = new Map([['m-1', { mode: fog, revealed: [] }]]);
  const ui = /** @type {any} */ ({
    state: { isGM: () => isGM, canDraw: () => canDraw },
    mapRenderer: { drawColor, drawWidth, fitToViewport: vi.fn() },
    setDrawTool: vi.fn(), setDrawColor: vi.fn(), setDrawWidth: vi.fn(), pingLocation: vi.fn(), toggleFog: vi.fn(), beginTokenPlacement: vi.fn(),
    openMapsPanel: vi.fn(), undoDrawing: vi.fn(), redoDrawing: vi.fn(), zoomIn: vi.fn(), zoomOut: vi.fn(), clearDrawings: vi.fn(),
  });
  const onFogOpen = vi.fn();
  const view = render(h(MapTray, { ui, isGM, fogOpen, onFogOpen }));
  const button = (name) => view.getByRole('button', { name });
  const names = () => view.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
  const pressed = (name) => button(name).getAttribute('aria-pressed');
  return { ui, onFogOpen, button, names, pressed, ...view };
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  activeMapIdSignal.value = null; activeMapToolSignal.value = 'pointer'; viewAsPlayerSignal.value = false; fogSignal.value = new Map();
});

const PLAY = ['Select', 'Measure', 'Ping'];
const SETUP = ['Player view', 'Fog', 'Walls', 'Lights', 'Pins', 'Paths', 'Token', 'Grid'];
const DRAW = ['Pencil', 'Line', 'Rectangle', 'Circle', 'Template (T)', 'Erase',
  'Red line', 'Blue line', 'Green line', 'Yellow line', 'Black line', 'White line', 'Thin line', 'Normal line', 'Thick line', 'Clear all'];
const VIEW = ['Undo', 'Redo', 'Zoom out', 'Zoom in', 'Fit to screen'];

describe('what lies in the tray', () => {
  it('is everything at once for the GM', () => {
    expect(mount().names()).toEqual([...PLAY, ...SETUP, ...DRAW, ...VIEW]);
  });

  it('leaves the GM\'s tools out for a player', () => {
    expect(mount({ isGM: false }).names()).toEqual([...PLAY, ...DRAW, ...VIEW]);
  });

  it('leaves the drawing tools out for a player who may not draw', () => {
    expect(mount({ isGM: false, canDraw: false }).names()).toEqual([...PLAY, ...VIEW]);
  });

  it('names a shortcut key in the tooltip and for a screen reader', () => {
    const { button } = mount();
    expect(button('Walls').title).toBe('Draw sight-blocking walls (W)');
    expect(button('Walls').getAttribute('aria-keyshortcuts')).toBe('W');
  });
});

describe('a tool', () => {
  it('goes in hand on a press, and back on a second press', () => {
    const { ui, button, pressed } = mount();
    expect(pressed('Select')).toBe('true');
    fireEvent.click(button('Walls'));
    expect(pressed('Walls')).toBe('true');
    expect(pressed('Select')).toBe('false');
    fireEvent.click(button('Walls'));
    expect(ui.setDrawTool.mock.calls.map(([t]) => t)).toEqual(['wall', 'pointer']);
  });

  it('of one shape is picked from the four of Template', () => {
    const { ui, button } = mount();
    fireEvent.click(button('Template (T)'));
    fireEvent.click(button(/^Cone/));
    expect(ui.setDrawTool).toHaveBeenCalledWith('template-cone');
    expect(button('Template: Cone (K)').textContent).toBe('Template');
  });
});

describe('a command', () => {
  it.each([['Ping', 'pingLocation'], ['Token', 'beginTokenPlacement'], ['Grid', 'openMapsPanel'], ['Undo', 'undoDrawing'], ['Redo', 'redoDrawing'], ['Zoom in', 'zoomIn'], ['Zoom out', 'zoomOut']])('%s runs %s, and is not a tool to hold', (name, run) => {
    const { ui, button, pressed } = mount();
    fireEvent.click(button(name));
    expect(ui[run]).toHaveBeenCalledTimes(1);
    expect(pressed(name)).toBeNull();
  });

  it('fits the map', () => {
    const { ui, button } = mount();
    fireEvent.click(button('Fit to screen'));
    expect(ui.mapRenderer.fitToViewport).toHaveBeenCalled();
  });

  it('Clear all asks before it deletes', () => {
    const { ui, button } = mount();
    fireEvent.click(button('Clear all'));
    expect(ui.clearDrawings).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"], [role="alertdialog"]')).not.toBeNull();
  });

  it('Player view goes on and off', () => {
    const { button, pressed } = mount();
    fireEvent.click(button('Player view'));
    expect(viewAsPlayerSignal.value).toBe(true);
    expect(pressed('Player view')).toBe('true');
  });
});

describe('Fog', () => {
  it('covers an uncovered map and opens its controls', () => {
    const { ui, onFogOpen, button } = mount();
    fireEvent.click(button('Fog'));
    expect(ui.toggleFog).toHaveBeenCalledTimes(1);
    expect(onFogOpen).toHaveBeenCalledWith(true);
  });

  it('only opens or closes its controls on a covered map', () => {
    const { ui, onFogOpen, button } = mount({ fog: FOG_MODES.HIDDEN, fogOpen: true });
    expect(button('Fog').getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button('Fog'));
    expect(onFogOpen).toHaveBeenCalledWith(false);
    expect(ui.toggleFog).not.toHaveBeenCalled();
  });
});

describe('the pen', () => {
  it('starts red and normal, and changes on a press', () => {
    const { ui, button, pressed } = mount();
    expect([pressed('Red line'), pressed('Normal line')]).toEqual(['true', 'true']);
    fireEvent.click(button('Blue line'));
    fireEvent.click(button('Thick line'));
    expect(ui.setDrawColor).toHaveBeenCalledWith(DRAW_COLORS.BLUE);
    expect(ui.setDrawWidth).toHaveBeenCalledWith(6);
    expect([pressed('Red line'), pressed('Blue line'), pressed('Normal line'), pressed('Thick line')]).toEqual(['false', 'true', 'false', 'true']);
  });

  it('is as it was left when the tray opens again', () => {
    const { pressed } = mount({ drawColor: DRAW_COLORS.GREEN, drawWidth: 2 });
    expect([pressed('Red line'), pressed('Green line'), pressed('Thin line')]).toEqual(['false', 'true', 'true']);
  });
});

describe('the places in the tray', () => {
  it('lie inside their group, and the groups follow each other without a gap', () => {
    let foot = 0;
    for (const { top, height, ids } of TRAY_GROUPS) {
      expect(top).toBe(foot);
      foot = top + height;
      for (const id of ids) {
        const [, y, , tall] = PLACES[id];
        expect(y, id).toBeGreaterThanOrEqual(top);
        expect(y + tall, id).toBeLessThanOrEqual(foot);
      }
    }
    expect(TRAY_GROUPS.flatMap((g) => g.ids).sort()).toEqual(Object.keys(PLACES).sort());
  });

  it('reach the page as numbers', () => {
    expect(placeStyle('fog')).toBe('--x: 144; --y: 97; --w: 60; --h: 40; --turn: -0.57deg');
  });
});
