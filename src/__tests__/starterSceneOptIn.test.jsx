import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { DiscoveryScreen } from '../standalone/DiscoveryScreen.jsx';
import { handleCreateRoom } from '../standalone/session.js';
import { createMinimalUI } from '../ui/ui-methods.js';

vi.mock('../map-renderer.js', () => ({
  MapRenderer: class { constructor() {} render() {} destroy() {} },
}));

describe('create form sample scene checkbox', () => {
  afterEach(cleanup);
  const app = () => /** @type {any} */ ({
    auth: { userId: '@gm:hs' }, setError: () => {}, loadDiscovery: async () => {}, handleCreateRoom: () => {},
  });

  it('starts off and is labelled in plain words', () => {
    const { container } = render(h(DiscoveryScreen, { app: app() }));
    const box = /** @type {HTMLInputElement} */ (container.querySelector('#create-room-starter'));
    expect(box.checked).toBe(false);
    expect(box.closest('label').textContent).toBe('Start with a sample scene');
    expect(container.querySelector(`#${box.getAttribute('aria-describedby')}`).textContent).toMatch(/one small room/i);
  });
});

describe('handleCreateRoom carries the sample scene choice', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  function makeApp(starterChecked) {
    const input = Object.assign(document.createElement('input'), { id: 'create-room-input', value: 'Camp' });
    const btn = Object.assign(document.createElement('button'), { id: 'create-room-btn' });
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'create-room-starter', checked: starterChecked });
    document.body.append(input, btn, box);
    return /** @type {any} */ ({
      doc: document,
      auth: { client: { createRoom: vi.fn().mockResolvedValue('!r:hs'), sdk: { sendStateEvent: vi.fn().mockResolvedValue(undefined) } } },
      enterRoom: vi.fn().mockResolvedValue(undefined),
      setError: vi.fn(), appLog: { add: vi.fn() }, matrixVTTClient: {},
    });
  }

  it('sets starterScene true when ticked', async () => {
    const a = makeApp(true);
    await handleCreateRoom(a);
    expect(a.matrixVTTClient.pendingCampaign.starterScene).toBe(true);
  });

  it('sets starterScene false when not ticked', async () => {
    const a = makeApp(false);
    await handleCreateRoom(a);
    expect(a.matrixVTTClient.pendingCampaign.starterScene).toBe(false);
  });
});

describe('setup wizard sample scene checkbox', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  function makeUI(pending) {
    const state = {
      tokens: new Map(), characters: new Map(), npcs: new Map(), items: new Map(),
      handouts: new Map(), tables: new Map(), maps: new Map(), settings: { systemConfig: null },
      constructor: { getGameSystemPresets: () => ({ dnd5e: { meta: { name: 'D&D 5e' } } }) },
    };
    const widgetManager = { userIdResolved: true, isAppClient: true, canEditRoomState: vi.fn().mockResolvedValue(true) };
    const ui = createMinimalUI(state, widgetManager, null);
    ui._pendingCampaign = pending;
    return ui;
  }
  const box = () => /** @type {HTMLInputElement} */ (document.querySelector('#wizard-starter'));

  it('starts off when the room was entered without a choice', async () => {
    await makeUI(null).showFirstTimeSetup({ bypassAuthCheck: true });
    expect(box().checked).toBe(false);
  });

  it('keeps the choice made on the create form', async () => {
    await makeUI({ name: 'Camp', system: 'dnd5e', starterScene: true }).showFirstTimeSetup({ bypassAuthCheck: true });
    expect(box().checked).toBe(true);
  });
});
