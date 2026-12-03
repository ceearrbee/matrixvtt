// A room switch or leave while initVTT is still awaiting stops the older
// init: it never builds a UI for the room the user already left.
import { describe, it, expect, vi, beforeEach } from 'vitest';

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

describe('MatrixVTTClient init generation', () => {
  let stateInits;
  let uisCreated;

  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    stateInits = [];
    uisCreated = [];
    vi.doMock('../client/ClientManager.js', () => ({
      ClientManager: class {
        setCredentials(_hs, _token, _user, roomId) { this.roomId = roomId; }
        async init() {}
        destroy() {}
      },
    }));
    vi.doMock('../state/StateManager.js', () => ({
      StateManager: class {
        constructor(clientManager) { this.clientManager = clientManager; }
        init() {
          const d = deferred();
          stateInits.push(d);
          return d.promise;
        }
        _clearAllState() {}
        destroy() {}
      },
    }));
    vi.doMock('../chat-integrator.js', () => ({
      ChatIntegrator: class { init() {} destroy() {} },
    }));
    vi.doMock('../ui/ui-methods.js', () => ({
      createUI: (state, clientManager) => {
        const ui = { roomId: clientManager.roomId, render() {}, destroy() {} };
        uisCreated.push(ui);
        return ui;
      },
    }));
  });

  it('a second initVTT wins over one still loading', async () => {
    const { MatrixVTTClient } = await import('../app-client.js');
    const client = new MatrixVTTClient();
    const first = client.initVTT('hs', 't', '@u:hs', '!a:hs');
    await vi.waitFor(() => expect(stateInits).toHaveLength(1));
    const second = client.initVTT('hs', 't', '@u:hs', '!b:hs');
    await vi.waitFor(() => expect(stateInits).toHaveLength(2));

    stateInits[1].resolve();
    await second;
    stateInits[0].resolve();
    await first;

    expect(uisCreated.map((u) => u.roomId)).toEqual(['!b:hs']);
    expect(client.ui.roomId).toBe('!b:hs');
  });

  it('destroy during init stops the init from building a UI', async () => {
    const { MatrixVTTClient } = await import('../app-client.js');
    const client = new MatrixVTTClient();
    const pending = client.initVTT('hs', 't', '@u:hs', '!a:hs');
    await vi.waitFor(() => expect(stateInits).toHaveLength(1));
    client.destroy();
    stateInits[0].resolve();
    await pending;

    expect(uisCreated).toHaveLength(0);
    expect(client.ui).toBeNull();
  });
});
