/**
 * A room switch or reload can stop the client while the SDK is still starting.
 * The SDK then clears its call handler and a later sync event throws, so the
 * client is built without voice and video (which the app never uses), and
 * ClientManager.init stops quietly when the SDK is gone.
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('matrix-js-sdk', () => {
  const mockClient = { on: vi.fn(), startClient: vi.fn(), stopClient: vi.fn() };
  return {
    createClient: vi.fn(() => mockClient),
    IndexedDBStore: class {},
    MemoryStore: class {},
    request: vi.fn(),
    Preset: { PrivateChat: 'private_chat' },
  };
});

import * as sdk from 'matrix-js-sdk';
import { MatrixClient } from '../MatrixClient.js';
import { ClientManager } from '../ClientManager.js';

describe('MatrixClient', () => {
  it('asks the SDK for no voip, so it never builds the call handler that stopClient clears', () => {
    new MatrixClient({ homeserver: 'https://matrix.org', accessToken: 't', userId: '@a:matrix.org' });
    expect(sdk.createClient.mock.calls.at(-1)[0].disableVoip).toBe(true);
  });
});

describe('ClientManager.init', () => {
  it('returns without wiring the adapter when the client was stopped while starting', async () => {
    class StoppedDuringStart {
      constructor() {
        this.homeserver = 'https://matrix.org';
        this.sdk = { getCapabilities: vi.fn() };
      }
      async start() { this.sdk = null; }
    }
    const manager = new ClientManager({ matrixClientClass: StoppedDuringStart });
    manager.setCredentials('https://matrix.org', 'tok', '@a:matrix.org', '!room:matrix.org');
    await expect(manager.init()).resolves.toBeUndefined();
    expect(manager.getApi()).toBeNull();
  });
});
