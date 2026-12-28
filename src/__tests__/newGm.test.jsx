/** Batch 4: what a new GM meets when inviting players and adding tokens and maps. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { h } from 'preact';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/preact';
import { showAddTokenDialog } from '../map/actions/tokens.js';
import { showTokenFormModal } from '../ui/TokenFormModal.jsx';
import { MapFormPanel } from '../ui/MapForm.jsx';
import { applyFieldErrors } from '../utils/forms.js';
import { placeSheetOnMap } from '../ui/entity/placement.js';

const MARA = { id: 'c-1', name: 'Mara', hp_max: 28, hp_current: 20, ac: 15, player_user_id: '@pat:s' };
const ORC = { id: 'n-1', name: 'Orc', hp_max: 15, ac: 13 };

function makeUi({ sheets = true } = {}) {
  const tokens = new Map();
  const state = {
    tokens, maps: new Map(), activeMapId: 'm1', map: { width_cells: 20, height_cells: 20 },
    characters: new Map(sheets ? [['c-1', MARA]] : []), npcs: new Map(sheets ? [['n-1', ORC]] : []),
    settings: { systemConfig: null }, isGM: () => true, widgetManager: { userId: '@gm:s' },
    updateToken: vi.fn(async (id, token) => { tokens.set(id, token); }),
  };
  const ui = /** @type {any} */ ({ state, widgetManager: { userId: '@gm:s' }, _toast: vi.fn(), createToken: vi.fn(async () => {}) });
  ui.placeSheetOnMap = (id, type, cell) => placeSheetOnMap(ui, id, type, cell);
  return ui;
}
const saved = (ui) => ui.state.updateToken.mock.calls[0]?.[1];
const submit = (id) => act(async () => { fireEvent.submit(document.getElementById(id)); });
const choose = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => { document.body.innerHTML = ''; });

describe('the Token tool', () => {
  const open = (ui) => showAddTokenDialog({ _ui: ui, state: ui.state }, 4, 5);

  it('puts a character on the pressed square, for its player to move', async () => {
    const ui = makeUi();
    open(ui);
    choose('Character', 'pc:c-1');
    expect(screen.queryByLabelText(/^Name/)).toBeNull();
    await submit('add-token-form');
    expect(saved(ui)).toMatchObject({ name: 'Mara', sheet_id: 'c-1', owner_user_id: '@pat:s', col: 4, row: 5, hp_current: 20 });
    await waitFor(() => expect(document.getElementById('add-token-modal')).toBeNull());
  });

  it('puts an NPC there as a foe', async () => {
    const ui = makeUi();
    open(ui);
    choose('Character', 'npc:n-1');
    await submit('add-token-form');
    expect(saved(ui)).toMatchObject({ name: 'Orc', sheet_id: 'n-1', disposition: 'hostile' });
  });

  it('keeps the form open when the save fails', async () => {
    const ui = makeUi();
    ui.state.updateToken.mockRejectedValue(new Error('offline'));
    expectConsoleError('[ErrorNotification] [state_write] Failed to place token');
    expectConsoleError('[ErrorNotification] Original error: Error: offline');
    open(ui);
    choose('Character', 'pc:c-1');
    await submit('add-token-form');
    expect(document.getElementById('add-token-modal')).not.toBeNull();
  });

  it.each([['npc', 'hostile'], ['pc', undefined]])('a plain %s token starts as %s', async (type, disposition) => {
    const ui = makeUi({ sheets: false });
    open(ui);
    expect(screen.queryByLabelText('Character')).toBeNull();
    fireEvent.input(screen.getByLabelText(/^Name/), { target: { value: 'Wolf' } });
    choose('Type', type);
    await submit('add-token-form');
    expect(saved(ui).disposition).toBe(disposition);
  });
});

describe('the full token form', () => {
  it('offers the same list, and places the chosen one', async () => {
    const ui = makeUi();
    showTokenFormModal(ui);
    choose('Character', 'pc:c-1');
    await submit('token-form');
    expect(ui.createToken).not.toHaveBeenCalled();
    expect(saved(ui)).toMatchObject({ sheet_id: 'c-1', owner_user_id: '@pat:s' });
  });

  it('starts an NPC as Hostile, and follows the type until the GM picks a side', () => {
    showTokenFormModal(makeUi({ sheets: false }));
    const side = /** @type {HTMLSelectElement} */ (screen.getByLabelText('Disposition'));
    expect(side.value).toBe('hostile');
    choose('Type', 'pc');
    expect(side.value).toBe('neutral');
    choose('Disposition', 'friendly');
    choose('Type', 'npc');
    expect(side.value).toBe('friendly');
  });

  it('folds colour, place and facing away', () => {
    showTokenFormModal(makeUi({ sheets: false }));
    const fold = document.querySelector('#token-form details.form-section--advanced');
    for (const id of ['color-picker', 'token-col', 'token-row', 'token-facing']) expect(fold.querySelector(`#${id}`)).not.toBeNull();
  });
});

describe('forms with a fold', () => {
  it('the map form folds the cell size and the offsets', () => {
    const ui = makeUi();
    render(h(MapFormPanel, {
      ui, selectedMap: { name: 'Keep', width_cells: 10, height_cells: 12, cell_px: 40 }, isNewMode: false, selectedId: 'm1',
      onSaved: vi.fn(), onCancel: vi.fn(), onCalibrate: vi.fn(), onNew: vi.fn(), submit: vi.fn(),
    }));
    for (const id of ['map-cell-px', 'map-grid-offset-x', 'map-grid-offset-y']) {
      expect(document.getElementById(id).closest('details')).not.toBeNull();
    }
    expect(document.getElementById('map-width').closest('details')).toBeNull();
    expect(document.getElementById('calibrate-grid-btn').closest('details')).toBeNull();
  });

  it('opens when a field inside it has a mistake', () => {
    document.body.innerHTML = '<form><details><summary>Advanced</summary><input id="x"></details></form>';
    applyFieldErrors(document.querySelector('form'), { x: 'Too far' }, { x: { id: 'x' } });
    expect(document.querySelector('details').open).toBe(true);
    expect(document.activeElement.id).toBe('x');
  });
});
