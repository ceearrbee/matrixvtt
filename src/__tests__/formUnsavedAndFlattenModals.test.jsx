/**
 * Item 6E: All authoring/form modals guard unsaved edits without false-positively
 * prompting on untouched close (or map switching), and launcher modals close
 * themselves before opening the next menu/form modal.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent } from '@testing-library/preact';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { showTableForm } from '../ui/tables/TableFormModal.jsx';
import { showItemForm } from '../ui/items-tab.js';
import { showSpellForm } from '../ui/spells-tab.js';
import { openMapsPanel } from '../ui/MapsPanel.jsx';
import { showSceneStartModal } from '../ui/SceneStartModal.js';
import { openLongPostModal } from '../ui/LongPostModal.js';
import { openSettingsModal } from '../ui/Settings.jsx';
import { showCharacterWizard } from '../ui/character-wizard.js';
import { renderSetupWizard, closeSetupWizard } from '../ui/SetupWizard.jsx';
import { showPinForm } from '../map/actions/pins.js';
import { showAddSkillOverrideForm } from '../ui/skills-tab.js';
import { openNewMenu } from '../ui/NewEntityMenu.jsx';
import { withFacade } from './helpers/withFacade.js';

function makeUi(isGM = true) {
  const char = { id: 'chr-1', name: 'Aria', skills: {}, inventory_ids: [], spell_ids: [] };
  const map1 = { id: 'map-1', name: 'Tavern', width_cells: 20, height_cells: 15, cell_px: 40 };
  const map2 = { id: 'map-2', name: 'Dungeon', width_cells: 24, height_cells: 18, cell_px: 40 };
  const state = withFacade({
    isGM: () => isGM,
    activeMapId: 'map-1',
    roomMapId: 'map-1',
    settings: {
      name: 'Test Campaign',
      system: 'dnd5e',
      grid_px: 40,
      gm_user_ids: ['@gm:s'],
      systemConfig: { spell_schools: ['Evocation'] },
    },
    constructor: {
      getGameSystemPresets: () => ({
        dnd5e: { meta: { name: 'D&D 5e' } },
      }),
    },
    roomMembers: [],
    characters: new Map([['chr-1', char]]),
    npcs: new Map(),
    items: new Map(),
    spells: new Map(),
    tables: new Map(),
    maps: new Map([['map-1', map1], ['map-2', map2]]),
    pins: new Map(),
    tokens: new Map(),
    walls: new Map(),
    templates: new Map(),
    lights: new Map(),
    pages: new Map(),
    handouts: new Map(),
    drawings: [],
    getCurrentCharacter: () => char,
    getCurrentCharacterId: () => 'chr-1',
    canEditEntity: () => true,
  });
  return {
    state,
    widgetManager: { userId: '@gm:s', roomId: '!r:s' },
    chat: { announcements: {} },
    _toast: vi.fn(),
    showEntityForm: vi.fn(),
    showItemForm: vi.fn((id) => showItemForm(uiProxy, id)),
    showSpellForm: vi.fn(),
    showTokenForm: vi.fn(),
    showTableForm: vi.fn(),
    showHandoutForm: vi.fn(),
    showPageForm: vi.fn(),
    openMapsPanel: vi.fn(),
  };
}

let uiProxy;

beforeEach(() => {
  document.body.innerHTML = '';
  sessionStorage.clear();
});

afterEach(() => {
  closeSetupWizard();
  closeAllOpenModals();
  document.body.innerHTML = '';
});

function closeBtn(id) {
  return /** @type {HTMLElement} */ (document.querySelector(`#${id} .modal-close`));
}

function assertGuarded(id, openFn, editFn) {
  act(() => { openFn(); });
  expect(document.querySelector(`#${id}`)).toBeTruthy();
  act(() => { closeBtn(id).click(); });
  expect(document.querySelector(`#${id}-discard-confirm`)).toBeNull();
  expect(document.querySelector(`#${id}`)).toBeNull();

  act(() => { openFn(); });
  act(() => { editFn(); });
  act(() => { closeBtn(id).click(); });
  expect(document.querySelector(`#${id}-discard-confirm`)).toBeTruthy();
  expect(document.querySelector(`#${id}`)).toBeTruthy();
}

describe('Item 6E: guardUnsaved on form modals', () => {
  it('guards TableFormModal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('table-form-modal', () => showTableForm(ui), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#table-name')).value = 'Loot';
    });
  });

  it('guards ItemForm modal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('item-form-modal', () => showItemForm(ui), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#item-name')).value = 'Sword';
    });
  });

  it('guards SpellForm modal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('spell-form-modal', () => showSpellForm(ui), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#spell-name')).value = 'Fireball';
    });
  });

  it('guards MapsPanel modal on edit, but allows switching maps untouched', () => {
    const ui = makeUi();
    act(() => { openMapsPanel(ui); });
    const dungeonItem = [...document.querySelectorAll('.maps-list-item, [data-map-id], button')]
      .find((el) => /Dungeon/.test(el.textContent || ''));
    if (dungeonItem) act(() => { dungeonItem.click(); });
    act(() => { closeBtn('maps-panel-modal').click(); });
    expect(document.querySelector('#maps-panel-modal-discard-confirm')).toBeNull();
    expect(document.querySelector('#maps-panel-modal')).toBeNull();

    act(() => { openMapsPanel(ui); });
    act(() => {
      /** @type {HTMLInputElement} */ (document.querySelector('#map-name')).value = 'Edited Tavern';
    });
    act(() => { closeBtn('maps-panel-modal').click(); });
    expect(document.querySelector('#maps-panel-modal-discard-confirm')).toBeTruthy();
  });

  it('guards SceneStartModal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('scene-start-modal', () => showSceneStartModal(ui), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#scene-title')).value = 'Act 1';
    });
  });

  it('guards LongPostModal on edit (even with existing draft) and closes cleanly when untouched', () => {
    const ui = makeUi();
    sessionStorage.setItem('vtt:chat-draft:!r:s', 'Existing draft');
    assertGuarded('long-post-modal', () => openLongPostModal({ ui }), () => {
      /** @type {HTMLTextAreaElement} */ (document.querySelector('#long-post-textarea')).value = 'Edited draft';
    });
  });

  it('guards Settings modal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('settings-modal', () => openSettingsModal(ui, { saveSettings: vi.fn() }), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#settings-name')).value = 'Renamed Campaign';
    });
  });

  it('guards CharacterWizard modal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('char-wizard-modal', () => showCharacterWizard(ui), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#wiz-name')).value = 'Kael';
    });
  });

  it('guards SetupWizard modal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('setup-wizard', () => renderSetupWizard(ui), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#campaign-name')).value = 'My Campaign';
    });
  });

  it('guards PinForm modal on edit and closes cleanly when untouched', () => {
    const mr = { state: makeUi().state };
    assertGuarded('pin-form-modal', () => showPinForm(mr, 2, 3), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#pin-label-input')).value = 'Secret Door';
    });
  });

  it('guards SkillOverrideForm modal on edit and closes cleanly when untouched', () => {
    const ui = makeUi();
    assertGuarded('skill-override-modal', () => showAddSkillOverrideForm(ui), () => {
      /** @type {HTMLInputElement} */ (document.querySelector('#skill-key')).value = 'arcana';
    });
  });
});

describe('Item 6E: flatten nested launcher modals', () => {
  it('openNewMenu keeps only the target form open after clicking a tile', () => {
    const ui = makeUi();
    uiProxy = ui;
    act(() => { openNewMenu(ui); });
    const itemTile = /** @type {HTMLElement} */ (document.querySelector('[data-new="item"]'));
    act(() => { fireEvent.click(itemTile); });
    expect(document.querySelector('#new-entity-modal')).toBeNull();
    expect(document.querySelector('#item-form-modal')).toBeTruthy();
  });
});
