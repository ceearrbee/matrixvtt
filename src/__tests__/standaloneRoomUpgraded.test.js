/**
 * A tombstoned room tells the standalone user it moved, the same way the
 * widget does, instead of leaving them on a table that no longer syncs.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { StandaloneApp } from '../standalone/bootstrap.js';
import { loadActiveRoom } from '../standalone/sessionStore.js';
import { VTT_EVENTS } from '../utils/constants.js';

let app;

afterEach(() => {
  app?.destroy();
  app = null;
  document.body.innerHTML = '';
});

function upgrade(replacementRoomId) {
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.ROOM_UPGRADED, { detail: { replacementRoomId } }));
}

describe('standalone room upgrade', () => {
  it('shows the room-upgraded notice and opens the replacement room', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const reload = vi.fn();
    app = new StandaloneApp({ container, win: Object.assign(Object.create(window), { location: { reload } }) });
    app.bindUI();

    upgrade('!new:example.com');

    expect(container.textContent).toContain('Room upgraded');
    const open = container.querySelector('button');
    expect(open.textContent).toBe('Open the new room');
    open.click();
    expect(loadActiveRoom()?.roomId).toBe('!new:example.com');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('stops listening once the app is destroyed', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    app = new StandaloneApp({ container });
    app.bindUI();
    app.destroy();

    upgrade('!new:example.com');

    expect(container.textContent).not.toContain('Room upgraded');
  });
});
