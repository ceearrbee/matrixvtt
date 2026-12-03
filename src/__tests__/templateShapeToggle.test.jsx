/**
 * The template button shows the current shape and opens a small picker
 * of the four shapes. A click no longer cycles, so a GM who wants the
 * square does not step through the cone and the line to reach it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import { fireEvent } from '@testing-library/preact';
import { MapStrip } from '../ui/MapStrip.jsx';
import {
  tablePhaseSignal, activeToolGroupSignal, activeMapToolSignal, toolbarLabelsSignal,
} from '../state/ui-signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

function makeUi() {
  return /** @type {any} */ ({
    state: {
      isGM: () => true,
      tokens: new Map(),
      maps: new Map(),
      map: loadTestMap(),
      settings: { name: 'r', systemConfig: {}, gm_user_ids: ['@me:m'] },
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      fog: { mode: null, revealed: [] },
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m' },
    setDrawTool: vi.fn(),
  });
}

const templateButton = (host) => host.querySelector('.dtb-btn[data-tool^="template-"]');
const picker = (host) => host.querySelector('[data-template-picker-menu]');
const shapeButtons = (host) => [...host.querySelectorAll('[data-template-shape]')];

describe('template shape picker', () => {
  let host;
  beforeEach(() => {
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.DRAWING;
    activeMapToolSignal.value = 'pointer';
    toolbarLabelsSignal.value = 'off';
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    activeMapToolSignal.value = 'pointer';
    toolbarLabelsSignal.value = 'auto';
  });

  it('adds no second button for the cone', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    expect(host.querySelectorAll('.dtb-btn[data-tool^="template-"]').length).toBe(1);
  });

  it('opens a picker on click and does not change the tool', () => {
    const ui = makeUi();
    render(h(MapStrip, { ui }), host);
    expect(picker(host)).toBeNull();
    fireEvent.click(templateButton(host));
    expect(picker(host)).not.toBeNull();
    expect(templateButton(host).getAttribute('aria-expanded')).toBe('true');
    expect(ui.setDrawTool).not.toHaveBeenCalled();
  });

  it('lists circle, cone, line and square with their keys', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    expect(shapeButtons(host).map((b) => b.textContent)).toEqual(['CircleT', 'ConeK', 'LineB', 'SquareS']);
  });

  it('picks a shape in one step and closes', () => {
    const ui = makeUi();
    render(h(MapStrip, { ui }), host);
    fireEvent.click(templateButton(host));
    fireEvent.click(host.querySelector('[data-template-shape="template-square"]'));
    expect(ui.setDrawTool).toHaveBeenCalledTimes(1);
    expect(ui.setDrawTool).toHaveBeenLastCalledWith('template-square');
    expect(picker(host)).toBeNull();
  });

  it('names the current shape on the button and marks it in the picker', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    fireEvent.click(host.querySelector('[data-template-shape="template-cone"]'));
    expect(templateButton(host).getAttribute('aria-label')).toMatch(/cone/i);
    expect(templateButton(host).getAttribute('data-tool')).toBe('template-cone');
    fireEvent.click(templateButton(host));
    const pressed = shapeButtons(host).filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed.map((b) => b.dataset.templateShape)).toEqual(['template-cone']);
  });

  it('shows the shape beside the icon when labels are on', () => {
    toolbarLabelsSignal.value = 'on';
    render(h(MapStrip, { ui: makeUi() }), host);
    expect(templateButton(host).querySelector('.dtb-btn__label').textContent).toBe('TemplateT');
    activeMapToolSignal.value = 'template-line';
    render(h(MapStrip, { ui: makeUi() }), host);
    expect(templateButton(host).querySelector('.dtb-btn__label').textContent).toBe('Template: LineB');
  });

  it('closes on Escape and gives focus back to the button', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    fireEvent.keyDown(picker(host), { key: 'Escape' });
    expect(picker(host)).toBeNull();
    expect(document.activeElement).toBe(templateButton(host));
  });

  it('closes on a press outside', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    fireEvent.pointerDown(document.body);
    expect(picker(host)).toBeNull();
  });

  it('gives focus back to the template button after a pick', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    host.querySelector('[data-template-shape="template-line"]').focus();
    fireEvent.click(host.querySelector('[data-template-shape="template-line"]'));
    expect(document.activeElement).toBe(templateButton(host));
  });

  it('closes when focus leaves the picker for somewhere else', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    fireEvent.focusOut(host.querySelector('[data-template-shape="template-cone"]'), { relatedTarget: document.body });
    expect(picker(host)).toBeNull();
  });

  it('stays open while focus moves between its own shapes and the button', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    const [circle, cone] = shapeButtons(host);
    fireEvent.focusOut(circle, { relatedTarget: cone });
    fireEvent.focusOut(circle, { relatedTarget: templateButton(host) });
    expect(picker(host)).not.toBeNull();
  });

  it('puts the popup state on the button, not on the group or its wrapper', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    fireEvent.click(templateButton(host));
    const button = templateButton(host);
    expect(button.getAttribute('aria-haspopup')).toBe('true');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe(picker(host).id);
    for (const el of [picker(host), button.parentElement]) {
      expect(el.hasAttribute('aria-expanded')).toBe(false);
      expect(el.hasAttribute('aria-haspopup')).toBe(false);
    }
  });
});
