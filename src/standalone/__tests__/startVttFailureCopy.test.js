/**
 * A campaign that fails to open shows plain copy on the discovery screen.
 * The raw library message goes to the log, never to the player.
 */
import { describe, it, expect, vi } from 'vitest';
import { startVTT } from '../session.js';

describe('startVTT failure', () => {
  it('shows one plain sentence with no raw Error text', async () => {
    expectConsoleError(/VTT init failed/);
    const setError = vi.fn();
    const app = /** @type {any} */ ({
      currentSession: null,
      appLog: { add: vi.fn() },
      showScreen: vi.fn(),
      setError,
      doc: { getElementById: () => ({}) },
      auth: { homeserver: 'https://hs', accessToken: 't', userId: '@me:hs' },
      matrixVTTClient: {
        initVTT: vi.fn().mockRejectedValue(new Error('Error: sdk internals exploded')),
      },
    });

    await startVTT(app, { roomId: '!r:hs', roomName: 'Camp' });

    expect(setError).toHaveBeenCalledWith('discovery-error', 'Failed to open campaign: Something went wrong. Try again.');
    expect(app.appLog.add).toHaveBeenCalledWith('error', expect.stringContaining('sdk internals exploded'));
  });
});
