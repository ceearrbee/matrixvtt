/**
 * Undo, Redo and the three zoom controls sit behind one "More" menu so
 * the Nav group is Select, Measure, Ping and (GM) View as player. The
 * menu is a WAI-ARIA menu button: arrows move, Escape closes, and focus
 * returns to the button.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { DrawToolbar } from '../ui/DrawToolbar.jsx';
import { activeToolGroupSignal, toolbarLabelsSignal } from '../state/ui-signals.js';
import { TOOL_GROUPS } from '../utils/constants.js';
import { closeAllModals } from '../utils/modal-helpers.js';

const makeUi = ({ isGM = true } = {}) => ({
  state: { isGM: () => isGM, canDraw: () => true },
  widgetManager: { userId: '@me:m' },
  undoDrawing: vi.fn(), redoDrawing: vi.fn(), clearDrawings: vi.fn(),
  zoomIn: vi.fn(), zoomOut: vi.fn(),
  mapRenderer: { fitToViewport: vi.fn() },
});

beforeEach(() => { toolbarLabelsSignal.value = 'off'; });
afterEach(() => {
  cleanup();
  closeAllModals();
  activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  toolbarLabelsSignal.value = 'auto';
});

const controls = (c) => [...c.querySelectorAll(
  '.draw-toolbar__content button, .draw-toolbar__content input, .draw-toolbar__content select',
)];
const more = (c) => c.querySelector('[data-map-more]');
const items = (c) => [...c.querySelectorAll('[role="menuitem"]')];
const open = (c) => { fireEvent.click(more(c)); return items(c); };

describe('the Nav group is lean', () => {
  it('a GM sees Select, Measure, Ping, View as player and More', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    expect(controls(container).map((b) => b.getAttribute('aria-label'))).toEqual([
      'Select/Move tool (V)', 'Measure tool (M)', 'Ping tool (G)', 'View as player', 'More map actions',
    ]);
  });

  it('a player sees Select, Measure, Ping and More', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi({ isGM: false }) }));
    expect(controls(container)).toHaveLength(4);
  });

  it('keeps Undo, Redo and zoom out of the DOM until More opens', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    for (const sel of ['[data-action="undo-drawing"]', '[data-action="redo-drawing"]', '#zoom-in', '#zoom-out', '#zoom-fit']) {
      expect(container.querySelector(sel), sel).toBeNull();
    }
  });
});

describe('the More menu', () => {
  it('is a menu button that starts closed', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    const btn = more(container);
    expect(btn.getAttribute('aria-haspopup')).toBe('menu');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('opens with Undo, Redo, Zoom in, Zoom out and Fit to screen, focus on the first', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    const list = open(container);
    expect(list.map((i) => i.textContent.replace(/Ctrl\+\w/, '').trim())).toEqual([
      'Undo', 'Redo', 'Zoom in', 'Zoom out', 'Fit to screen',
    ]);
    expect(more(container).getAttribute('aria-expanded')).toBe('true');
    expect(more(container).getAttribute('aria-controls')).toBe(container.querySelector('[role="menu"]').id);
    expect(document.activeElement).toBe(list[0]);
  });

  it('opens from the keyboard with ArrowDown and moves with the arrow keys, Home and End', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    fireEvent.keyDown(more(container), { key: 'ArrowDown' });
    const list = items(container);
    expect(document.activeElement).toBe(list[0]);
    fireEvent.keyDown(list[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(list[1]);
    fireEvent.keyDown(list[1], { key: 'End' });
    expect(document.activeElement).toBe(list[list.length - 1]);
    fireEvent.keyDown(list[list.length - 1], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(list[0]);
    fireEvent.keyDown(list[0], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(list[list.length - 1]);
    fireEvent.keyDown(list[0], { key: 'Home' });
    expect(document.activeElement).toBe(list[0]);
  });

  it('closes on Escape and returns focus to the button', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    const list = open(container);
    fireEvent.keyDown(list[2], { key: 'Escape' });
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(more(container));
  });

  it('closes on a press outside', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    open(container);
    fireEvent.pointerDown(document.body);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('runs Undo and Redo, then closes and returns focus to the button', () => {
    const ui = makeUi();
    const { container } = render(h(DrawToolbar, { ui }));
    fireEvent.click(open(container)[0]);
    expect(ui.undoDrawing).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(more(container));
    fireEvent.click(open(container)[1]);
    expect(ui.redoDrawing).toHaveBeenCalledTimes(1);
  });

  it('keeps the menu open across zoom steps so a repeat zoom is one click each', () => {
    const ui = makeUi();
    const { container } = render(h(DrawToolbar, { ui }));
    const list = open(container);
    fireEvent.click(list[2]);
    fireEvent.click(list[2]);
    fireEvent.click(list[3]);
    expect(ui.zoomIn).toHaveBeenCalledTimes(2);
    expect(ui.zoomOut).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="menu"]')).not.toBeNull();
  });

  it('fits the map to the screen and closes', () => {
    const ui = makeUi();
    const { container } = render(h(DrawToolbar, { ui }));
    fireEvent.click(open(container)[4]);
    expect(ui.mapRenderer.fitToViewport).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('names what Undo and Redo cover, with the shortcut, in the item tooltip', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    const [undo, redo] = open(container);
    expect(undo.getAttribute('title')).toMatch(/tokens.*fog.*walls|fog.*walls/);
    expect(undo.getAttribute('title')).toMatch(/your own/i);
    expect(undo.getAttribute('title')).toMatch(/Ctrl\+Z/);
    expect(redo.getAttribute('title')).toMatch(/Ctrl\+Y/);
  });

  it('adds Clear all drawings in the Draw group and keeps it behind a confirm', () => {
    activeToolGroupSignal.value = TOOL_GROUPS.DRAWING;
    const ui = makeUi();
    const { container } = render(h(DrawToolbar, { ui }));
    expect(container.querySelector('[data-map-overflow]')).toBeNull();
    const list = open(container);
    const clear = list.find((i) => i.id === 'clear-drawings');
    expect(clear.textContent).toContain('Clear all drawings');
    fireEvent.click(clear);
    expect(ui.clearDrawings).not.toHaveBeenCalled();
    document.querySelector('[data-confirm]').click();
    expect(ui.clearDrawings).toHaveBeenCalledTimes(1);
  });

  it('leaves Clear all out of the Nav group', () => {
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    expect(open(container).some((i) => i.id === 'clear-drawings')).toBe(false);
  });

  it('shows the word More when toolbar labels are on', () => {
    toolbarLabelsSignal.value = 'on';
    const { container } = render(h(DrawToolbar, { ui: makeUi() }));
    expect(more(container).textContent).toContain('More');
  });
});

describe('More menu on a phone', () => {
  const css = fs.readFileSync('src/styles.css', 'utf8');
  const phone = css.slice(css.indexOf('Mobile: bottom-tab, one-pane shell'));

  it('opens upward from the bottom-anchored toolbar so it is not clipped', () => {
    const rule = phone.match(/\.dtb-more__menu \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('top: auto');
    expect(rule).toContain('bottom: calc(100% + var(--space-xs))');
  });
});
