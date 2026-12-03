/**
 * GM tools lost its Templates tab, and the Content library menu row needs
 * the standalone client. A GM inside Element still reaches the NPC
 * templates through New > NPC > Load from library.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/preact';
import { openNewMenu } from '../ui/NewEntityMenu.jsx';
import { showEntityForm } from '../ui/EntityForm.jsx';
import { buildGlobalMenuItems } from '../ui/global-menu-items.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { ENTITY_TYPES } from '../utils/constants.js';

function makeWidgetUi() {
  const systemConfig = {
    npc: { templates: [{ name: 'Cave Goblin', cr: '1/4', hp_max: 7, ac: 15, speed: 30 }] },
    attributes: [],
  };
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => true,
      characters: new Map(), npcs: new Map(), items: new Map(), spells: new Map(),
      settings: { system: 'dnd5e', systemConfig },
    },
    widgetManager: { isAppClient: false, getMatrixClient: () => null },
    _toast: vi.fn(),
  });
  ui.showEntityForm = (type) => showEntityForm(ui, type);
  return ui;
}

afterEach(() => {
  closeAllOpenModals();
  document.body.innerHTML = '';
});

describe('widget-mode GM and NPC templates', () => {
  it('has no Content library row in the global menu', () => {
    const keys = buildGlobalMenuItems(makeWidgetUi(), { isGM: true, canLeave: false }).map((i) => i.key);
    expect(keys).not.toContain('library');
  });

  it('reaches the Templates source from New > NPC > Load from library', async () => {
    const ui = makeWidgetUi();
    openNewMenu(ui);
    fireEvent.click(/** @type {HTMLElement} */ (document.querySelector('[data-new="npc"]')));

    const modal = /** @type {HTMLElement} */ (document.querySelector('#entity-form-modal'));
    expect(modal.querySelector('#entity-form').getAttribute('data-entity-type')).toBe(ENTITY_TYPES.NPC);
    fireEvent.click(/** @type {HTMLElement} */ (modal.querySelector('[data-load-from-library]')));

    await waitFor(() => expect(modal.querySelector('#library-kind')).not.toBeNull());
    expect(/** @type {HTMLSelectElement} */ (modal.querySelector('#library-source')).value).toBe('templates');
    expect(/** @type {HTMLSelectElement} */ (modal.querySelector('#library-kind')).value).toBe('npc');
    await waitFor(() => expect(modal.querySelector('[data-library-row]')?.textContent).toContain('Cave Goblin'));
  });
});
