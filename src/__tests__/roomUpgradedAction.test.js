// A room upgrade screen offers the one useful next step for the mode: open
// the replacement room in the standalone app, nothing that reloads the old
// room in the widget.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { roomUpgradedHandler } from '../ui/room-upgraded.js';
import { renderFatalError } from '../utils/appErrorView.js';

afterEach(() => { document.body.innerHTML = ''; });

function upgraded(replacementRoomId) {
  return new CustomEvent('vtt:room-upgraded', { detail: { replacementRoomId } });
}

describe('room upgraded screen', () => {
  it('opens the replacement room from its one button', () => {
    const mount = document.createElement('div');
    const openRoom = vi.fn();
    roomUpgradedHandler(() => mount, {
      hint: 'This campaign moved to a new room.',
      actionLabel: 'Open the new room',
      onAction: openRoom,
    })(upgraded('!new:hs'));
    const buttons = mount.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toBe('Open the new room');
    buttons[0].click();
    expect(openRoom).toHaveBeenCalledWith('!new:hs');
  });

  it('shows no button when the mode has nothing useful to offer', () => {
    const mount = document.createElement('div');
    roomUpgradedHandler(() => mount, { hint: 'Add the widget to the new room.' })(upgraded('!new:hs'));
    expect(mount.querySelector('button')).toBeNull();
    expect(mount.textContent).toContain('!new:hs');
  });
});

describe('renderFatalError action', () => {
  it('can relabel or drop its button', () => {
    const mount = document.createElement('div');
    renderFatalError(mount, { title: 'T', actionLabel: 'Do it' }, vi.fn());
    expect(mount.querySelector('[data-reload-app]').textContent).toBe('Do it');
    renderFatalError(mount, { title: 'T', actionLabel: null });
    expect(mount.querySelector('button')).toBeNull();
  });
});
