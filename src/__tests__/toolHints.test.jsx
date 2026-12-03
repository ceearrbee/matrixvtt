/**
 * One-line first-use hints the first time a GM opens the wall or light
 * tools. Dismissible, and remembered per user. Fog has a stepped hint of
 * its own in firstUseHints.test.jsx.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/preact';
import { h } from 'preact';
import { ToolHint } from '../ui/ToolHint.jsx';
import { hintForTool } from '../ui/tool-hints.js';
import { activeMapToolSignal } from '../state/ui-signals.js';
import { FOG_BRUSH_TOOLS } from '../utils/ui-constants.js';

const ME = '@me:m';
const makeUi = (isGM = true, userId = ME) => ({
  state: { isGM: () => isGM },
  widgetManager: { userId, roomId: '!r:m' },
});

beforeEach(() => {
  localStorage.clear();
  activeMapToolSignal.value = 'pointer';
});
afterEach(() => {
  activeMapToolSignal.value = 'pointer';
});

describe('hintForTool', () => {
  it('names a hint for walls and lights', () => {
    expect(hintForTool('wall')).toBe('walls');
    expect(hintForTool('light')).toBe('lights');
  });

  it('leaves fog to the stepped hint, and has none for other tools', () => {
    expect(hintForTool(FOG_BRUSH_TOOLS.REVEAL)).toBeNull();
    expect(hintForTool(FOG_BRUSH_TOOLS.HIDE)).toBeNull();
    expect(hintForTool('pencil')).toBeNull();
    expect(hintForTool('pointer')).toBeNull();
  });
});

describe('ToolHint', () => {
  it('shows one line the first time the GM picks the wall tool', () => {
    const { container } = render(h(ToolHint, { ui: makeUi() }));
    expect(container.querySelector('.tool-hint')).toBeNull();
    act(() => { activeMapToolSignal.value = 'wall'; });
    const hint = container.querySelector('.tool-hint');
    expect(hint.textContent).toMatch(/draw a wall/i);
    expect(hint.querySelectorAll('p')).toHaveLength(1);
  });

  it('shows the light hint too', () => {
    const { container } = render(h(ToolHint, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = 'light'; });
    expect(container.querySelector('.tool-hint').textContent).toMatch(/place a light/i);
  });

  it('shows no line for a fog tool, which has its own stepped hint', () => {
    const { container } = render(h(ToolHint, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = FOG_BRUSH_TOOLS.REVEAL; });
    expect(container.querySelector('.tool-hint')).toBeNull();
  });

  it('goes when the tool changes', () => {
    const { container } = render(h(ToolHint, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = 'wall'; });
    act(() => { activeMapToolSignal.value = 'pointer'; });
    expect(container.querySelector('.tool-hint')).toBeNull();
  });

  it('does not come back once it has been shown', () => {
    const first = render(h(ToolHint, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(first.container.querySelector('.tool-hint')).not.toBeNull();
    first.unmount();
    activeMapToolSignal.value = 'pointer';
    const second = render(h(ToolHint, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(second.container.querySelector('.tool-hint')).toBeNull();
  });

  it('is dismissed with a button and stays dismissed', () => {
    const { container, getByRole } = render(h(ToolHint, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = 'wall'; });
    fireEvent.click(getByRole('button', { name: 'Dismiss hint' }));
    expect(container.querySelector('.tool-hint')).toBeNull();
    expect(localStorage.getItem(`vtt:tool-hint-seen:walls::${ME}`)).toBe('1');
  });

  it('remembers each hint per user', () => {
    localStorage.setItem(`vtt:tool-hint-seen:walls::${ME}`, '1');
    const other = render(h(ToolHint, { ui: makeUi(true, '@other:m') }));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(other.container.querySelector('.tool-hint')).not.toBeNull();
  });

  it('keeps the walls hint seen without hiding the light hint', () => {
    localStorage.setItem(`vtt:tool-hint-seen:walls::${ME}`, '1');
    const { container } = render(h(ToolHint, { ui: makeUi() }));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(container.querySelector('.tool-hint')).toBeNull();
    act(() => { activeMapToolSignal.value = 'light'; });
    expect(container.querySelector('.tool-hint')).not.toBeNull();
  });

  it('is for the GM only', () => {
    const { container } = render(h(ToolHint, { ui: makeUi(false) }));
    act(() => { activeMapToolSignal.value = 'wall'; });
    expect(container.querySelector('.tool-hint')).toBeNull();
  });
});
