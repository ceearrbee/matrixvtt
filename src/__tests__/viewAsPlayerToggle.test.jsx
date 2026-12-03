/**
 * The View as player toggle in the map toolbar: GM only, a real button
 * with aria-pressed, and local to this client.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { DrawToolbar } from '../ui/DrawToolbar.jsx';
import { viewAsPlayerSignal } from '../state/ui-signals.js';

function makeUi(isGM) {
  return {
    state: { isGM: () => isGM, canDraw: () => true, sendRoomEvent: vi.fn(), sendStateEvent: vi.fn() },
    widgetManager: {},
  };
}

beforeEach(() => { viewAsPlayerSignal.value = false; });

describe('View as player toggle', () => {
  it('is offered to the GM as a toggle button that starts off', () => {
    const { getByRole } = render(h(DrawToolbar, { ui: makeUi(true) }));
    const button = getByRole('button', { name: 'View as player' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.tabIndex).not.toBe(-1);
  });

  it('is not offered to a player', () => {
    const { queryByRole } = render(h(DrawToolbar, { ui: makeUi(false) }));
    expect(queryByRole('button', { name: 'View as player' })).toBeNull();
  });

  it('flips the local view and the pressed state, with no room write', () => {
    const ui = makeUi(true);
    const { getByRole } = render(h(DrawToolbar, { ui }));
    const button = getByRole('button', { name: 'View as player' });
    fireEvent.click(button);
    expect(viewAsPlayerSignal.value).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(ui.state.sendStateEvent).not.toHaveBeenCalled();
    expect(ui.state.sendRoomEvent).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(viewAsPlayerSignal.value).toBe(false);
  });
});
