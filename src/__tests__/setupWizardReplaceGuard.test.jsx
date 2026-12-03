/**
 * "Create campaign" replaces what the room holds. Local state can look
 * empty because the snapshot failed to load, so a room with no loaded
 * entities is checked on the server first: a published snapshot means a
 * campaign is there and needs the typed confirm, and an unreadable room
 * is not touched at all.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';

const probe = vi.hoisted(() => ({ state: vi.fn() }));
vi.mock('../utils/room-snapshot-probe.js', () => ({
  probeRoomSnapshotState: (/** @type {any[]} */ ...args) => probe.state(...args),
}));
vi.mock('../ui/setup/save-flow.js', () => ({
  runSetupFlow: vi.fn(async (_ui, _choice, onDone) => { onDone(); }),
}));

import { renderSetupWizard, closeSetupWizard } from '../ui/SetupWizard.jsx';
import { runSetupFlow } from '../ui/setup/save-flow.js';

class FakeState {
  static getGameSystemPresets() {
    return { dnd5e: { name: 'D&D 5e' } };
  }
}

function makeUi({ residualTokens = 0 } = {}) {
  const tokens = new Map();
  for (let i = 0; i < residualTokens; i++) tokens.set(`t${i}`, { id: `t${i}` });
  const state = Object.assign(new FakeState(), {
    tokens, characters: new Map(), npcs: new Map(),
    items: new Map(), spells: new Map(), handouts: new Map(),
    tables: new Map(), maps: new Map(), walls: new Map(),
    templates: new Map(), pins: new Map(), lights: new Map(),
    pages: new Map(), drawings: [],
  });
  return /** @type {any} */ ({
    state,
    _forceWizard: true,
    widgetManager: { userId: '@u:hs', roomId: '!r:hs', isAppClient: true, getApi: () => ({}) },
  });
}

const flush = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const createButton = () => [...document.querySelectorAll('.wizard-actions button')]
  .find((b) => b.textContent === 'Create campaign');

async function clickCreate(ui) {
  renderSetupWizard(ui);
  await flush();
  fireEvent.click(createButton());
  await flush();
}

beforeEach(() => { document.body.innerHTML = ''; vi.mocked(runSetupFlow).mockClear(); });
afterEach(() => { closeSetupWizard(); probe.state.mockReset(); });

describe('Create campaign in a room that looks empty', () => {
  it('goes straight through when the server confirms there is no snapshot', async () => {
    probe.state.mockResolvedValue('absent');
    await clickCreate(makeUi());
    expect(runSetupFlow).toHaveBeenCalledTimes(1);
    expect(document.querySelector('#confirm-typed-modal')).toBeNull();
  });

  it('asks for the typed confirm when the server holds a snapshot', async () => {
    probe.state.mockResolvedValue('present');
    await clickCreate(makeUi());
    expect(runSetupFlow).not.toHaveBeenCalled();
    const dialog = document.querySelector('#confirm-typed-modal');
    expect(dialog.textContent).toMatch(/already holds a campaign/i);

    const input = dialog.querySelector('[data-typed-input]');
    fireEvent.input(input, { target: { value: 'DELETE' } });
    await flush();
    fireEvent.click(dialog.querySelector('[data-confirm]'));
    await flush();
    expect(runSetupFlow).toHaveBeenCalledTimes(1);
  });

  it('leaves the room alone when the typed confirm is cancelled', async () => {
    probe.state.mockResolvedValue('present');
    await clickCreate(makeUi());
    fireEvent.click(document.querySelector('#confirm-typed-modal [data-cancel]'));
    await flush();
    expect(runSetupFlow).not.toHaveBeenCalled();
    expect(createButton().disabled).toBe(false);
  });

  it('refuses to replace anything when the server cannot be read', async () => {
    probe.state.mockResolvedValue('unknown');
    await clickCreate(makeUi());
    expect(runSetupFlow).not.toHaveBeenCalled();
    expect(document.querySelector('#setup-wizard [role="alert"]').textContent)
      .toMatch(/could not check whether this room already holds a campaign/i);
    expect(createButton().disabled).toBe(false);
  });

  it('keeps the count-based confirm when entities are loaded, without asking the server', async () => {
    await clickCreate(makeUi({ residualTokens: 3 }));
    expect(probe.state).not.toHaveBeenCalled();
    expect(document.querySelector('#confirm-typed-modal').textContent).toMatch(/3 maps, tokens/);
    expect(runSetupFlow).not.toHaveBeenCalled();
  });
});
