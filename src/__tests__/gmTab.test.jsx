/**
 * GMTab hosts the GM tools (Tables, Environment, Damage log) via
 * sub-navigation. Defaults to Tables; sub-nav buttons swap the panel.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import { tablesSignal } from '../state/signals.js';
import { GMTab } from '../ui/GMTab.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';

function makeUi() {
  return {
    state: {
      isGM: () => true,
      tables: new Map(),
      settings: { system: 'dnd5e', environment: {} },
      damageLog: [],
    },
    widgetManager: { isAppClient: false, getMatrixClient: () => null },
    showTokenForm: vi.fn(),
    showItemForm: vi.fn(),
    showEntityForm: vi.fn(),
    showTableForm: vi.fn(),
    rollTable: vi.fn(),
    deleteTable: vi.fn(),
    rollInitiative: vi.fn(),
    prevTurn: vi.fn(),
    nextTurn: vi.fn(),
    endCombat: vi.fn(),
    exportState: vi.fn(),
    exportCharactersMarkdown: vi.fn(),
    exportNPCsMarkdown: vi.fn(),
    showImportMarkdownDialog: vi.fn(),
  };
}

describe('<GMTab>', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    closeAllOpenModals();
    render(null, host);
    host.remove();
    tablesSignal.value = new Map();
  });

  it('renders sub-nav buttons for each remaining section', () => {
    render(h(GMTab, { ui: makeUi() }), host);
    const navText = host.querySelector('[data-gm-subnav]')?.textContent || '';
    expect(navText).toMatch(/tables/i);
    expect(navText).toMatch(/environment/i);
    expect(navText).toMatch(/damage/i);
    for (const gone of [/combat/i, /fog/i, /templates/i, /import/i, /add/i]) {
      expect(navText).not.toMatch(gone);
    }
  });

  it('defaults to the Tables sub-panel', () => {
    render(h(GMTab, { ui: makeUi() }), host);
    expect(host.querySelector('.gm-panel--tables')).toBeTruthy();
    expect(host.querySelector('.gm-panel--env')).toBeNull();
  });

  it('switching sub-nav swaps the rendered panel', async () => {
    render(h(GMTab, { ui: makeUi() }), host);
    host.querySelector('[data-gm-subnav-id="env"]')?.click();
    await new Promise(r => setTimeout(r, 0));
    expect(host.querySelector('.gm-panel--env')).toBeTruthy();
    expect(host.querySelector('.gm-panel--tables')).toBeNull();
  });

  it('renders nothing for non-GM users', () => {
    const ui = makeUi();
    ui.state.isGM = () => false;
    render(h(GMTab, { ui }), host);
    expect(host.querySelector('[data-gm-subnav]')).toBeNull();
  });
});
