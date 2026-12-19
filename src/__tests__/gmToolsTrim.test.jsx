/**
 * GM tools kept three tabs. Add, Templates and Fog only redirected,
 * Combat repeated the initiative strip, and Import/Export moved into
 * Settings. Each dropped action still needs a home, and the panels
 * that served them must be gone rather than left as dead code.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, h } from 'preact';
import { GMTab } from '../ui/GMTab.jsx';
import { buildPaletteCommands } from '../ui/palette-commands.js';
import { buildGlobalMenuItems } from '../ui/global-menu-items.js';
import { closeAllOpenModals } from '../ui/modal-host.js';

const root = resolve(import.meta.dirname, '../..');

function makeUi() {
  return /** @type {any} */ ({
    state: {
      isGM: () => true,
      tables: new Map(),
      settings: { system: 'dnd5e', environment: {} },
      damageLog: [],
    },
    widgetManager: { isAppClient: false, getMatrixClient: () => null },
    healAll: vi.fn(), clearAllConditions: vi.fn(),
  });
}

describe('GM tools tabs', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    closeAllOpenModals();
    render(null, host);
    host.remove();
  });

  it('lists Tables, Clocks, Guides, Environment and Damage log only', () => {
    render(h(GMTab, { ui: makeUi() }), host);
    const ids = [...host.querySelectorAll('[data-gm-subnav-id]')].map((b) => b.getAttribute('data-gm-subnav-id'));
    expect(ids).toEqual(['tables', 'clocks', 'guides', 'env', 'damage']);
  });

  it('opens on Tables', () => {
    render(h(GMTab, { ui: makeUi() }), host);
    expect(host.querySelector('.gm-panel--tables')).toBeTruthy();
  });
});

describe('panels that lost their tab are deleted', () => {
  it.each([
    'src/ui/gm/panels/AddEntitiesPanel.jsx',
    'src/ui/gm/panels/CombatPanel.jsx',
    'src/ui/gm/panels/FogPanel.jsx',
    'src/ui/gm/panels/ImportExportPanel.jsx',
    'src/ui/CombatAutomationPanel.jsx',
    'src/ui/capabilities/gm-ops.js',
  ])('%s is gone', (rel) => {
    expect(existsSync(resolve(root, rel)), rel).toBe(false);
  });
});

describe('every dropped GM tools action keeps a home', () => {
  const GM = { isGM: true, combatActive: false };
  const ids = (opts) => buildPaletteCommands(makeUi(), opts).map((c) => c.id);

  it('fog actions stay in the palette (and the Scene group of the map toolbar)', () => {
    for (const id of ['fog-toggle', 'reveal-all', 'hide-all']) expect(ids(GM), id).toContain(id);
  });

  it('start and end combat stay in the palette', () => {
    expect(ids(GM)).toContain('roll-initiative');
    expect(ids({ ...GM, combatActive: true })).toContain('end-combat');
  });

  it('heal all and clear conditions join the palette, which is now their only home', () => {
    expect(ids(GM)).toContain('heal-all');
    expect(ids(GM)).toContain('clear-conditions');
  });

  it('runs heal all and clear conditions through the ui methods the panel used', () => {
    const ui = makeUi();
    const cmds = buildPaletteCommands(ui, GM);
    cmds.find((c) => c.id === 'heal-all').run();
    cmds.find((c) => c.id === 'clear-conditions').run();
    expect(ui.healAll).toHaveBeenCalledTimes(1);
    expect(ui.clearAllConditions).toHaveBeenCalledTimes(1);
  });

  it('keeps the bulk token commands away from players', () => {
    const player = ids({ isGM: false, combatActive: false });
    expect(player).not.toContain('heal-all');
    expect(player).not.toContain('clear-conditions');
  });

  it('templates stay one click from the Content library in standalone mode', () => {
    const standalone = /** @type {any} */ ({
      widgetManager: { isAppClient: true, getMatrixClient: () => ({}) },
    });
    const keys = buildGlobalMenuItems(standalone, { isGM: true, canLeave: false }).map((i) => i.key);
    expect(keys).toContain('library');
  });
});
