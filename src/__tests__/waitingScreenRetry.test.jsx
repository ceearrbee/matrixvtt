/**
 * The waiting-for-GM screen's Retry checks whether the GM has set up a
 * campaign since. It does not rerun the permission check that put the
 * player on this screen.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/preact';

vi.mock('../utils/room-snapshot-probe.js', () => ({ probeRoomSnapshotState: vi.fn() }));

import { showWaitingForGM } from '../ui/WelcomeModals.jsx';
import { probeRoomSnapshotState } from '../utils/room-snapshot-probe.js';
import { closeAllOpenModals } from '../ui/modal-host.js';

afterEach(() => { closeAllOpenModals(); document.body.innerHTML = ''; vi.restoreAllMocks(); });

function open() {
  const ui = /** @type {any} */ ({
    widgetManager: { getApi: () => ({}) },
    showFirstTimeSetup: vi.fn(),
  });
  showWaitingForGM(ui, true);
  const retry = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Retry');
  return { ui, retry };
}

describe('waiting-for-GM Retry', () => {
  it('says the GM is still needed when no campaign exists yet, and keeps the screen open', async () => {
    vi.mocked(probeRoomSnapshotState).mockResolvedValue('absent');
    const { ui, retry } = open();
    fireEvent.click(retry);

    await waitFor(() => expect(document.querySelector('[data-waiting-status]').textContent).toMatch(/no campaign yet/i));
    expect(ui.showFirstTimeSetup).not.toHaveBeenCalled();
    expect(document.getElementById('waiting-gm-modal')).not.toBeNull();
  });

  it('says it could not check when the lookup fails', async () => {
    vi.mocked(probeRoomSnapshotState).mockResolvedValue('unknown');
    const { retry } = open();
    fireEvent.click(retry);

    await waitFor(() => expect(document.querySelector('[data-waiting-status]').textContent).toMatch(/could not check/i));
  });

  it('reloads to load the campaign once one exists', async () => {
    vi.mocked(probeRoomSnapshotState).mockResolvedValue('present');
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const { retry } = open();
    fireEvent.click(retry);

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    vi.unstubAllGlobals();
  });

  it('asks the GM, not the room admin, when sign-in fails', () => {
    showWaitingForGM(/** @type {any} */ ({ widgetManager: {} }), false);
    const text = document.getElementById('waiting-gm-modal').textContent;
    expect(text).toContain('ask the GM');
    expect(text).not.toMatch(/admin/i);
  });
});
