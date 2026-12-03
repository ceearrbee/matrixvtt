// Destructive confirms name their action on the button and use the danger style.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';

const calls = vi.hoisted(() => []);

vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirm: (message, onConfirm, options = {}) => { calls.push({ kind: 'confirm', message, options }); },
  confirmed: async (message, options = {}) => { calls.push({ kind: 'confirmed', message, options }); return false; },
  confirmAsync: (message, onConfirm, options = {}) => { calls.push({ kind: 'confirmAsync', message, options }); },
  confirmTyped: (message, phrase, onConfirm, options = {}) => {
    calls.push({ kind: 'confirmTyped', message, phrase, options });
  },
}));

import { deleteTable } from '../ui/tables/deleteTable.js';
import { deleteHandout } from '../ui/handouts-panel.js';
import { deleteMap } from '../ui/maps/deleteMap.js';
import { removeToken } from '../map/actions/tokens.js';
import { endCombat } from '../ui/combat/turn-flow.js';
import { revealAllFog, hideAllFog } from '../ui/gm/fog-ops.js';
import { SettingsAdvanced } from '../ui/settings/SettingsActions.jsx';
import { LibraryBrowser } from '../ui/library/LibraryBrowser.jsx';

function makeUi() {
  return {
    state: {
      isGM: () => true,
      tables: new Map([['t1', { name: 'Loot', entries: [] }]]),
      handouts: new Map([['h1', { title: 'Letter' }]]),
      maps: new Map([['m1', { name: 'Cave', width_cells: 10, height_cells: 8 }]]),
      tokens: new Map([['k1', { name: 'Goblin' }]]),
      map: { width_cells: 2, height_cells: 2 },
      fog: { mode: 'hidden', revealed: [] },
      settings: { name: 'Lost Mine' },
    },
  };
}

function last() {
  return calls[calls.length - 1];
}

beforeEach(() => { calls.length = 0; });
afterEach(cleanup);

describe('destructive confirms name the action and use the danger style', () => {
  it.each([
    ['deleteTable', (ui) => deleteTable(ui, 't1'), 'Delete table'],
    ['deleteHandout', (ui) => deleteHandout(ui, 'h1'), 'Delete handout'],
    ['deleteMap', (ui) => deleteMap(ui, 'm1'), 'Delete map'],
    ['removeToken', (ui) => removeToken(ui, 'k1'), 'Remove token'],
    ['endCombat', (ui) => endCombat(ui), 'End combat'],
    ['revealAllFog', (ui) => revealAllFog(ui), 'Reveal all fog'],
    ['hideAllFog', (ui) => hideAllFog(ui), 'Hide all fog'],
  ])('%s', async (_name, run, label) => {
    await run(makeUi());
    expect(last().options.confirmText).toBe(label);
    expect(last().options.confirmClass).toBe('dbt--danger');
  });

  it('library delete uses the real danger class', async () => {
    const source = {
      id: 'personal', label: 'My library', writable: true,
      listEntries: vi.fn(async () => [{ id: 'lib-1', kind: 'npc', name: 'Goblin', data: {}, updated_at: 0 }]),
      deleteEntry: vi.fn(), renameEntry: vi.fn(),
    };
    const { container, getByText } = render(h(LibraryBrowser, { ui: { _toast: vi.fn() }, sources: [source] }));
    await waitFor(() => expect(container.querySelector('[data-library-row="lib-1"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-library-row="lib-1"]'));
    await waitFor(() => getByText('Delete'));
    fireEvent.click(getByText('Delete'));
    expect(last().options.confirmClass).toBe('dbt--danger');
    expect(last().options.confirmText).toBe('Delete entry');
  });

  it('delete campaign asks the GM to type the campaign name', () => {
    const ui = makeUi();
    const { getByText } = render(h(SettingsAdvanced, { ui, ops: { deleteSession: vi.fn() }, isGM: true, onClose: vi.fn() }));
    fireEvent.click(getByText('Delete campaign'));
    expect(last().kind).toBe('confirmTyped');
    expect(last().phrase).toBe('Lost Mine');
    expect(last().options.confirmText).toBe('Delete campaign');
    expect(String(last().message)).not.toMatch(/!/);
  });
});
