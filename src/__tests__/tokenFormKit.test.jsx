/**
 * The token form on the shared kit: grouped sections, visible help lines,
 * per-field validation, and position bounds taken from the active map.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, act } from '@testing-library/preact';
import { showTokenFormModal } from '../ui/TokenFormModal.jsx';
import { tokensSignal } from '../state/signals.js';

function makeUi(token, map = null) {
  const tokens = new Map();
  if (token) tokens.set(token.id, token);
  tokensSignal.value = new Map(tokens);
  const maps = new Map(map ? [[map.id, map]] : []);
  return /** @type {any} */ ({
    state: { tokens, maps, activeMapId: map?.id ?? null, settings: { systemConfig: null } },
    updateToken: vi.fn().mockResolvedValue(true),
    createToken: vi.fn().mockResolvedValue(true),
    widgetManager: { uploadMedia: vi.fn(), userId: '@me:hs' },
    _toast: vi.fn(),
  });
}

async function submit() {
  await act(async () => { fireEvent.submit(document.getElementById('token-form')); });
}

beforeEach(() => { document.body.innerHTML = ''; });

describe('token form on the kit', () => {
  it('groups fields into Basics, Stats, Position and a collapsed Advanced', () => {
    showTokenFormModal(makeUi(null));
    const legends = [...document.querySelectorAll('#token-form legend')].map((l) => l.textContent);
    expect(legends).toEqual(['Basics', 'Stats', 'Position']);
    const advanced = document.querySelector('#token-form details.form-section--advanced');
    expect(advanced.querySelector('summary').textContent).toBe('Advanced');
    expect(advanced.open).toBe(false);
  });

  it('shows help as visible text instead of label tooltips', () => {
    showTokenFormModal(makeUi(null));
    expect(document.querySelectorAll('#token-form label[title]')).toHaveLength(0);
    const sight = screen.getByLabelText(/sight radius/i);
    const helpId = sight.getAttribute('aria-describedby');
    expect(document.getElementById(helpId).textContent).toMatch(/opens fog/i);
  });

  it('labels column and row with visible labels', () => {
    showTokenFormModal(makeUi(null));
    expect(screen.getByLabelText('Column').getAttribute('aria-label')).toBe(null);
    expect(screen.getByLabelText('Row').getAttribute('aria-label')).toBe(null);
  });

  it('bounds the position by the active map size', () => {
    const map = { id: 'm1', width_cells: 40, height_cells: 30 };
    showTokenFormModal(makeUi(null, map));
    expect(screen.getByLabelText('Column').getAttribute('max')).toBe('39');
    expect(screen.getByLabelText('Row').getAttribute('max')).toBe('29');
  });

  it('rejects a column off the map and does not save', async () => {
    const map = { id: 'm1', width_cells: 10, height_cells: 10 };
    const token = { id: 't1', name: 'Goblin', col: 0, row: 0 };
    const ui = makeUi(token, map);
    showTokenFormModal(ui, 't1');
    screen.getByLabelText('Column').value = '25';
    await submit();
    expect(ui.updateToken).not.toHaveBeenCalled();
    expect(document.getElementById('token-col-error')).toBeTruthy();
  });

  it('requires a name', async () => {
    const ui = makeUi(null);
    showTokenFormModal(ui);
    await submit();
    expect(ui.createToken).not.toHaveBeenCalled();
    expect(document.getElementById('token-name-error').textContent).toMatch(/name/i);
  });

  it('saves a valid edit and closes', async () => {
    const token = { id: 't1', name: 'Goblin', col: 2, row: 3, hp_current: 5, hp_max: 7 };
    const ui = makeUi(token);
    showTokenFormModal(ui, 't1');
    await submit();
    expect(ui.updateToken).toHaveBeenCalledWith('t1', expect.objectContaining({ name: 'Goblin', col: 2, row: 3, hp_current: 5, hp_max: 7 }));
    expect(document.getElementById('token-form')).toBe(null);
  });

  it('uses the kit footer with a plain verb label', () => {
    showTokenFormModal(makeUi(null));
    const buttons = [...document.querySelectorAll('#token-form .form-footer button')].map((b) => b.textContent);
    expect(buttons).toEqual(['Cancel', 'Add token']);
  });
});
