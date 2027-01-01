/**
 * Global keyboard shortcuts are wired by the `useKeyboardShortcuts`
 * Preact hook (mounted from App.jsx). We pin the contract: tool
 * letters route through ui.mapRenderer.setTool when not typing in a
 * form field; Cmd/Ctrl-Z leaves text undo alone while typing and only
 * claims the press when a map undo ran; GM-only tool keys are gated by
 * ui.state.isGM().
 *
 * Regression: every shortcut must bind exactly once. A previous double-
 * binding (legacy `setupKeyboardShortcuts` + the hook) caused
 * Ctrl+Shift+D to fire twice and toggle the debug bar on-then-off in
 * the same tick.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, act } from '@testing-library/preact';
import { useKeyboardShortcuts } from '../ui/useKeyboardShortcuts.js';
import { setAccessibilitySetting } from '../ui/settings-helpers.js';

// Minimal Preact host that runs the hook with a given `ui` controller.
function HookHost({ ui }) {
  useKeyboardShortcuts(ui);
  return null;
}

function makeUi({ isGM = true, combatActive = false, myTurn = false } = {}) {
  const undoSpy = vi.fn();
  const redoSpy = vi.fn();
  return {
    mapRenderer: {
      setTool: vi.fn(),
    },
    pingLocation: vi.fn(),
    nextTurn: vi.fn(),
    prevTurn: vi.fn(),
    _isMyCombatTurn: () => myTurn,
    state: {
      isGM: () => isGM,
      initiative: { active: combatActive, order: [], current_index: 0, round: 1 },
      undoDrawing: undoSpy,
      redoDrawing: redoSpy,
    },
    undoDrawing: () => { if (!isGM) return false; undoSpy(); return true; },
    redoDrawing: () => { if (!isGM) return false; redoSpy(); return true; },
    toggleDebugMode: vi.fn(),
    widgetManager: { userId: '@me:m', roomId: '!r:m' },
  };
}

function dispatch(opts) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...opts });
  window.dispatchEvent(event);
  return event;
}

let ui;
let unmount;
beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  ui = makeUi();
  ({ unmount } = render(h(HookHost, { ui })));
});
afterEach(() => { unmount?.(); });

describe('global keyboard shortcuts', () => {
  it('letter v selects the pointer tool', () => {
    dispatch({ key: 'v', code: 'KeyV' });
    expect(ui.mapRenderer.setTool).toHaveBeenCalledWith('pointer');
  });

  it('letter w (wall) is gated by GM role', () => {
    unmount();
    ui = makeUi({ isGM: false });
    ({ unmount } = render(h(HookHost, { ui })));
    dispatch({ key: 'w', code: 'KeyW' });
    expect(ui.mapRenderer.setTool).not.toHaveBeenCalled();
  });

  it('letter g arms a ping through the same path as the toolbar button', () => {
    dispatch({ key: 'g', code: 'KeyG' });
    expect(ui.pingLocation).toHaveBeenCalledTimes(1);
  });

  it('letter t selects the circle template', () => {
    dispatch({ key: 't', code: 'KeyT' });
    expect(ui.mapRenderer.setTool).toHaveBeenCalledWith('template-circle');
  });

  it('letter k selects the cone template, the shape the tool letter had no home for', () => {
    dispatch({ key: 'k', code: 'KeyK' });
    expect(ui.mapRenderer.setTool).toHaveBeenCalledWith('template-cone');
  });

  it('letter k is open to players like the other template tools', () => {
    unmount();
    ui = makeUi({ isGM: false });
    ({ unmount } = render(h(HookHost, { ui })));
    dispatch({ key: 'k', code: 'KeyK' });
    expect(ui.mapRenderer.setTool).toHaveBeenCalledWith('template-cone');
  });

  it('Alt+P is unbound now that Prep is gone', () => {
    const event = dispatch({ key: 'p', code: 'KeyP', altKey: true });
    expect(event.defaultPrevented).toBe(false);
  });

  it('Ctrl+Z undoes a drawing and claims the press', () => {
    const event = dispatch({ key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(ui.state.undoDrawing).toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('Ctrl+Z inside a text input is left to the browser text undo', () => {
    const input = document.createElement('textarea');
    document.body.appendChild(input);
    input.focus();
    const event = dispatch({ key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(ui.state.undoDrawing).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('Ctrl+Shift+Z and Ctrl+Y inside a text input are left to the browser', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    const a = dispatch({ key: 'Z', code: 'KeyZ', ctrlKey: true, shiftKey: true });
    const b = dispatch({ key: 'y', code: 'KeyY', ctrlKey: true });
    expect(ui.state.redoDrawing).not.toHaveBeenCalled();
    expect(a.defaultPrevented).toBe(false);
    expect(b.defaultPrevented).toBe(false);
  });

  it('Ctrl+Z with nothing to undo does not claim the press', () => {
    unmount();
    ui = makeUi({ isGM: false });
    ({ unmount } = render(h(HookHost, { ui })));
    const event = dispatch({ key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(event.defaultPrevented).toBe(false);
  });

  it('tool letters do NOT fire while a text input is focused', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    dispatch({ key: 'v', code: 'KeyV' });
    expect(ui.mapRenderer.setTool).not.toHaveBeenCalled();
  });

  it('tool letters do not fire inside a contenteditable region', () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    editor.tabIndex = 0;
    document.body.appendChild(editor);
    editor.focus();
    dispatch({ key: 'v', code: 'KeyV' });
    expect(ui.mapRenderer.setTool).not.toHaveBeenCalled();
  });

  it('tool letters do not fire while a tab list has focus', () => {
    document.body.innerHTML = '<div role="tablist"><button role="tab">A</button></div>';
    document.querySelector('[role="tab"]').focus();
    dispatch({ key: 'v', code: 'KeyV' });
    expect(ui.mapRenderer.setTool).not.toHaveBeenCalled();
  });

  it('single-key shortcuts can be turned off, leaving modifier shortcuts on', () => {
    setAccessibilitySetting('single_key_shortcuts', false);
    dispatch({ key: 'v', code: 'KeyV' });
    dispatch({ key: 'd', code: 'KeyD', ctrlKey: true, shiftKey: true });
    expect(ui.mapRenderer.setTool).not.toHaveBeenCalled();
    expect(ui.toggleDebugMode).toHaveBeenCalledTimes(1);
  });

  it('unmounting the hook host detaches the listeners', () => {
    act(() => { unmount(); });
    dispatch({ key: 'v', code: 'KeyV' });
    expect(ui.mapRenderer.setTool).not.toHaveBeenCalled();
  });

  it('Ctrl+Shift+D works while the chat composer has the focus', () => {
    const composer = document.body.appendChild(document.createElement('textarea'));
    composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', ctrlKey: true, shiftKey: true, bubbles: true }));
    expect(ui.toggleDebugMode).toHaveBeenCalledTimes(1);
  });

  it('holding a key repeats its shortcut', () => {
    dispatch({ key: 'g', code: 'KeyG', repeat: true });
    expect(ui.pingLocation).toHaveBeenCalledTimes(1);
  });

  it('Ctrl+Shift+D fires toggleDebugMode exactly once per keypress', () => {
    // A duplicate setupKeyboardShortcuts call double-binds every
    // shortcut, toggling localStorage[vtt:debug] on then off in the
    // same tick so the debug bar looks broken.
    dispatch({ key: 'd', code: 'KeyD', ctrlKey: true, shiftKey: true });
    expect(ui.toggleDebugMode).toHaveBeenCalledTimes(1);
  });

  it('] advances turn and [ rewinds turn for GM during active combat', () => {
    unmount();
    ui = makeUi({ isGM: true, combatActive: true });
    ({ unmount } = render(h(HookHost, { ui })));
    dispatch({ key: ']', code: 'BracketRight' });
    expect(ui.nextTurn).toHaveBeenCalledTimes(1);
    dispatch({ key: '[', code: 'BracketLeft' });
    expect(ui.prevTurn).toHaveBeenCalledTimes(1);
  });

  it('] advances turn for active player during their turn, but [ stays GM-only', () => {
    unmount();
    ui = makeUi({ isGM: false, combatActive: true, myTurn: true });
    ({ unmount } = render(h(HookHost, { ui })));
    dispatch({ key: ']', code: 'BracketRight' });
    dispatch({ key: '[', code: 'BracketLeft' });
    expect(ui.nextTurn).toHaveBeenCalledTimes(1);
    expect(ui.prevTurn).not.toHaveBeenCalled();
  });

  it('] and [ do nothing when combat is inactive, outside player turn, or typing in an input', () => {
    unmount();
    ui = makeUi({ isGM: false, combatActive: true, myTurn: false });
    ({ unmount } = render(h(HookHost, { ui })));
    dispatch({ key: ']', code: 'BracketRight' });
    expect(ui.nextTurn).not.toHaveBeenCalled();

    unmount();
    ui = makeUi({ isGM: true, combatActive: false });
    ({ unmount } = render(h(HookHost, { ui })));
    dispatch({ key: ']', code: 'BracketRight' });
    dispatch({ key: '[', code: 'BracketLeft' });
    expect(ui.nextTurn).not.toHaveBeenCalled();
    expect(ui.prevTurn).not.toHaveBeenCalled();

    unmount();
    ui = makeUi({ isGM: true, combatActive: true });
    ({ unmount } = render(h(HookHost, { ui })));
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    dispatch({ key: ']', code: 'BracketRight' });
    dispatch({ key: '[', code: 'BracketLeft' });
    expect(ui.nextTurn).not.toHaveBeenCalled();
    expect(ui.prevTurn).not.toHaveBeenCalled();
  });
});
