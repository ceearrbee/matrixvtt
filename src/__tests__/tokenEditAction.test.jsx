import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/preact';
import { showTokenContextMenu } from '../map/context-menus.js';
import { buildTokenBarActions } from '../ui/token-bar-actions.js';
import { showTokenFormModal } from '../ui/TokenFormModal.jsx';
import { updateToken } from '../ui/tokens-panel.js';

describe('5A: edit, resize, and rotate existing tokens', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => { document.body.innerHTML = ''; });

  it('showTokenContextMenu offers Edit token to GM and owner, and calls ui.showTokenForm(id)', () => {
    const token = { id: 't1', name: 'Goblin', type: 'npc', owner_user_id: '@p1:hs' };
    const ui = { showTokenForm: vi.fn() };
    const makeMr = (isGM, userId) => ({
      _ui: ui,
      state: {
        isGM: () => isGM,
        tokens: new Map([['t1', token]]),
        initiative: { active: false, order: [] },
        widgetManager: { userId },
      },
    });

    const gmMenu = showTokenContextMenu(makeMr(true, '@gm:hs'), token, 0, 0);
    const gmEdit = [...gmMenu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Edit token');
    expect(gmEdit).toBeTruthy();
    gmEdit.click();
    expect(ui.showTokenForm).toHaveBeenCalledWith('t1');

    ui.showTokenForm.mockClear();
    const ownerMenu = showTokenContextMenu(makeMr(false, '@p1:hs'), token, 0, 0);
    const ownerEdit = [...ownerMenu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Edit token');
    expect(ownerEdit).toBeTruthy();
    ownerEdit.click();
    expect(ui.showTokenForm).toHaveBeenCalledWith('t1');

    const otherMenu = showTokenContextMenu(makeMr(false, '@other:hs'), token, 0, 0);
    const otherEdit = [...otherMenu.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Edit token');
    expect(otherEdit).toBeUndefined();
  });

  it('buildTokenBarActions includes Edit token for GM and owner and excludes it for others', () => {
    const token = { id: 't1', name: 'Hero', type: 'pc', owner_user_id: '@p1:hs' };
    const ui = { showTokenForm: vi.fn() };

    const gmEdit = buildTokenBarActions({ isGM: true, isOwner: false, token }).find((a) => a.id === 'edit');
    expect(gmEdit?.label).toBe('Edit token');
    gmEdit.run(ui);
    expect(ui.showTokenForm).toHaveBeenCalledWith('t1');

    ui.showTokenForm.mockClear();
    const ownerEdit = buildTokenBarActions({ isGM: false, isOwner: true, token }).find((a) => a.id === 'edit');
    expect(ownerEdit?.label).toBe('Edit token');
    ownerEdit.run(ui);
    expect(ui.showTokenForm).toHaveBeenCalledWith('t1');

    const otherEdit = buildTokenBarActions({ isGM: false, isOwner: false, token }).find((a) => a.id === 'edit');
    expect(otherEdit).toBeUndefined();
  });

  it('TokenFormModal edits facing in degrees (0-359) and saves radians or null', async () => {
    const token = {
      id: 't1', name: 'Orc', type: 'npc', size: 1, col: 2, row: 3,
      hp_current: 15, hp_max: 15, ac: 13, facing: Math.PI / 2,
    };
    const ui = {
      state: { tokens: new Map([['t1', token]]), settings: { systemConfig: null } },
      updateToken: vi.fn().mockResolvedValue(true),
      createToken: vi.fn().mockResolvedValue(true),
      widgetManager: { userId: '@gm:hs' },
      _toast: vi.fn(),
    };

    showTokenFormModal(ui, 't1');
    const facingInput = /** @type {HTMLInputElement} */ (screen.getByLabelText(/facing/i));
    expect(facingInput.value).toBe('90');

    fireEvent.input(facingInput, { target: { value: '180' } });
    fireEvent.change(document.getElementById('token-size'), { target: { value: '2' } });
    fireEvent.submit(document.getElementById('token-form'));
    await Promise.resolve();
    await Promise.resolve();

    const [id, patch] = ui.updateToken.mock.calls[0];
    expect(id).toBe('t1');
    expect(patch.size).toBe(2);
    expect(patch.facing).toBeCloseTo(Math.PI, 5);

    document.body.innerHTML = '';
    ui.updateToken.mockClear();
    showTokenFormModal(ui, 't1');
    fireEvent.input(screen.getByLabelText(/facing/i), { target: { value: '' } });
    fireEvent.submit(document.getElementById('token-form'));
    await Promise.resolve();
    await Promise.resolve();
    expect(ui.updateToken.mock.calls[0][1].facing).toBeNull();
  });

  it('updateToken preserves facing and TokenFormModal extended fields when saving', async () => {
    const existing = {
      id: 't1', name: 'Orc', type: 'npc', size: 1, col: 1, row: 1,
      map_id: 'm1', sheet_id: null, hp_current: 10, hp_max: 10, ac: 12,
    };
    const stateUpdate = vi.fn().mockResolvedValue(undefined);
    const ui = {
      state: {
        tokens: new Map([['t1', existing]]),
        isGM: () => true,
        updateToken: stateUpdate,
      },
      updateMapPanel: vi.fn(),
      _toast: vi.fn(),
    };
    await updateToken(ui, 't1', {
      name: 'Orc Chief',
      type: 'npc',
      size: 2,
      col: 1,
      row: 1,
      hp_current: 20,
      hp_max: 20,
      ac: 14,
      color: '#185FA5',
      facing: Math.PI,
      vision_radius: 60,
    });
    expect(stateUpdate).toHaveBeenCalledWith('t1', expect.objectContaining({
      name: 'Orc Chief',
      size: 2,
      facing: Math.PI,
      vision_radius: 60,
    }));
  });
});
