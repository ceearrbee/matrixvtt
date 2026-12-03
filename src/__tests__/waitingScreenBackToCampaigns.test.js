// "Back to campaigns" on the waiting-for-GM screen returns to the campaign
// list; it does not leave the room, which would need a new invite to undo.
import { describe, it, expect, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { showWaitingForGM } from '../ui/WelcomeModals.jsx';
import { VTT_EVENTS } from '../utils/constants.js';

afterEach(() => { document.body.innerHTML = ''; });

describe('waiting-for-GM screen', () => {
  it('returns to the campaign list without leaving the room', () => {
    const fired = [];
    const record = (e) => fired.push(e.type);
    window.addEventListener(VTT_EVENTS.RETURN_TO_ROOMS, record);
    window.addEventListener(VTT_EVENTS.LEAVE_ROOM, record);
    showWaitingForGM(/** @type {any} */ ({ widgetManager: { isAppClient: true } }), true);
    const back = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Back to campaigns');
    fireEvent.click(back);
    window.removeEventListener(VTT_EVENTS.RETURN_TO_ROOMS, record);
    window.removeEventListener(VTT_EVENTS.LEAVE_ROOM, record);
    expect(fired).toEqual([VTT_EVENTS.RETURN_TO_ROOMS]);
  });
});
