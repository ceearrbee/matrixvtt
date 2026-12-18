/**
 * Contextual token action bar (tldraw pattern): selecting a token
 * surfaces its 3-5 most common actions next to the map instead of
 * burying them mid-way down a 15-item context menu.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import { fireEvent, act } from '@testing-library/preact';
import { showTokenContextMenu } from '../map/context-menus.js';
import { buildTokenBarActions } from '../ui/token-bar-actions.js';
import { TokenActionBar } from '../ui/TokenActionBar.jsx';
import {
  selectedTokenSignal, selectedTokenIdsSignal, companionCollapsedSignal, activeTabSignal, selectedNPCIdSignal,
} from '../state/ui-signals.js';
import { tokensSignal } from '../state/signals.js';

const TOKEN = { id: 't1', name: 'Goblin', type: 'npc', owner_user_id: null, visible: true };

describe('buildTokenBarActions', () => {
  it('gives the GM sheet, edit, damage, heal, condition, hide, act as, and remove', () => {
    const ids = buildTokenBarActions({ isGM: true, isOwner: false, token: TOKEN }).map((a) => a.id);
    expect(ids).toEqual(['sheet', 'edit', 'damage', 'heal', 'condition', 'hide', 'act-as', 'remove']);
  });

  it('keeps remove from owners and from a group selection', () => {
    expect(buildTokenBarActions({ isGM: false, isOwner: true, token: TOKEN }).map((a) => a.id)).not.toContain('remove');
    expect(buildTokenBarActions({ isGM: true, isOwner: false, token: TOKEN, selectionSize: 3 }).map((a) => a.id)).not.toContain('remove');
  });

  it('gives an owner sheet, edit, damage, and heal', () => {
    const ids = buildTokenBarActions({ isGM: false, isOwner: true, token: TOKEN }).map((a) => a.id);
    expect(ids).toEqual(['sheet', 'edit', 'damage', 'heal']);
  });

  it('gives everyone else only the sheet', () => {
    const ids = buildTokenBarActions({ isGM: false, isOwner: false, token: TOKEN }).map((a) => a.id);
    expect(ids).toEqual(['sheet']);
  });

  it('labels the hide action by current visibility', () => {
    const shown = buildTokenBarActions({ isGM: true, isOwner: false, token: TOKEN });
    expect(shown.find((a) => a.id === 'hide').label).toBe('Hide');
    const hidden = buildTokenBarActions({ isGM: true, isOwner: false, token: { ...TOKEN, visible: false } });
    expect(hidden.find((a) => a.id === 'hide').label).toBe('Show');
  });
});

describe('TokenActionBar', () => {
  let host;
  function makeUi({ isGM = true } = {}) {
    return /** @type {any} */ ({
      state: { isGM: () => isGM, tokens: tokensSignal.value },
      widgetManager: { userId: '@me:m' },
      mapRenderer: {
        showDamageDialog: vi.fn(),
        showConditionDialog: vi.fn(),
        toggleTokenVisibility: vi.fn(),
        removeToken: vi.fn(),
      },
    });
  }
  beforeEach(() => {
    tokensSignal.value = new Map([[TOKEN.id, TOKEN]]);
    selectedTokenSignal.value = null;
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    selectedTokenSignal.value = null;
    tokensSignal.value = new Map();
  });

  it('renders nothing without a selection', () => {
    render(h(TokenActionBar, { ui: makeUi() }), host);
    expect(host.querySelector('.token-action-bar')).toBeNull();
  });

  it('shows the selected token name and actions, wired to the renderer', () => {
    selectedTokenSignal.value = TOKEN.id;
    const ui = makeUi();
    render(h(TokenActionBar, { ui }), host);
    const bar = host.querySelector('.token-action-bar');
    expect(bar).not.toBeNull();
    expect(bar.textContent).toContain('Goblin');
    fireEvent.click(bar.querySelector('[data-bar-action="damage"]'));
    expect(ui.mapRenderer.showDamageDialog).toHaveBeenCalledWith(TOKEN.id, 'damage');
    fireEvent.click(bar.querySelector('[data-bar-action="condition"]'));
    expect(ui.mapRenderer.showConditionDialog).toHaveBeenCalledWith(TOKEN.id);
  });

  it('puts a Remove button on the bar for the GM, which asks the renderer to remove it (it confirms)', () => {
    selectedTokenSignal.value = TOKEN.id;
    const ui = makeUi();
    render(h(TokenActionBar, { ui }), host);
    const remove = host.querySelector('[data-bar-action="remove"]');
    expect(remove.textContent).toBe('Remove');
    expect(remove.classList.contains('dbt--danger')).toBe(true);
    fireEvent.click(remove);
    expect(ui.mapRenderer.removeToken).toHaveBeenCalledWith(TOKEN.id);
  });

  it('shows a player no Remove button', () => {
    selectedTokenSignal.value = TOKEN.id;
    render(h(TokenActionBar, { ui: makeUi({ isGM: false }) }), host);
    expect(host.querySelector('[data-bar-action="remove"]')).toBeNull();
  });

  it('clears when the selection clears', () => {
    selectedTokenSignal.value = TOKEN.id;
    render(h(TokenActionBar, { ui: makeUi() }), host);
    expect(host.querySelector('.token-action-bar')).not.toBeNull();
    selectedTokenSignal.value = null;
    return Promise.resolve().then(() => {
      expect(host.querySelector('.token-action-bar')).toBeNull();
    });
  });

  it('suppresses the bar when companion is expanded and inspecting the same entity', () => {
    selectedTokenSignal.value = TOKEN.id;
    companionCollapsedSignal.value = false;
    activeTabSignal.value = 'npc';
    selectedNPCIdSignal.value = TOKEN.id;

    render(h(TokenActionBar, { ui: makeUi() }), host);
    expect(host.querySelector('#token-action-bar')).toBeNull();

    // When companion is collapsed, bar renders
    companionCollapsedSignal.value = true;
    render(h(TokenActionBar, { ui: makeUi() }), host);
    expect(host.querySelector('#token-action-bar')).not.toBeNull();

    // When companion is open but inspecting a different entity, bar renders
    companionCollapsedSignal.value = false;
    selectedNPCIdSignal.value = 'other-npc';
    render(h(TokenActionBar, { ui: makeUi() }), host);
    expect(host.querySelector('#token-action-bar')).not.toBeNull();
  });

  describe('More button', () => {
    const more = () => host.querySelector('[data-bar-more]');

    function makeMoreUi(opts) {
      const ui = makeUi(opts);
      ui.mapRenderer.showTokenContextMenu = vi.fn();
      return ui;
    }

    it('opens the token context menu above the bar, so long-press is not the only way', () => {
      selectedTokenSignal.value = TOKEN.id;
      const ui = makeMoreUi();
      render(h(TokenActionBar, { ui }), host);
      more().getBoundingClientRect = () => ({ left: 120, bottom: 64, top: 40, right: 180 });
      fireEvent.click(more());
      expect(ui.mapRenderer.showTokenContextMenu).toHaveBeenCalledWith(TOKEN, 120, 64, { above: 40 });
    });

    it('is a named button that announces a menu and is reachable by Tab', () => {
      selectedTokenSignal.value = TOKEN.id;
      render(h(TokenActionBar, { ui: makeMoreUi() }), host);
      expect(more().tagName).toBe('BUTTON');
      expect(more().textContent).toBe('More');
      expect(more().getAttribute('aria-haspopup')).toBe('menu');
      expect(more().getAttribute('aria-label')).toBe('More actions for Goblin');
      expect(more().tabIndex).not.toBe(-1);
    });

    it('comes after the other actions', () => {
      selectedTokenSignal.value = TOKEN.id;
      render(h(TokenActionBar, { ui: makeMoreUi() }), host);
      const last = [...host.querySelectorAll('.token-action-bar button')].pop();
      expect(last).toBe(more());
    });

    it('is there for a player who owns nothing, since the menu holds View Sheet', () => {
      selectedTokenSignal.value = TOKEN.id;
      render(h(TokenActionBar, { ui: makeMoreUi({ isGM: false }) }), host);
      expect(more()).not.toBeNull();
    });

    it('is left out for a group selection, which has no single menu', () => {
      selectedTokenSignal.value = TOKEN.id;
      selectedTokenIdsSignal.value = new Set(['t1', 't2']);
      render(h(TokenActionBar, { ui: makeMoreUi() }), host);
      expect(more()).toBeNull();
      selectedTokenIdsSignal.value = new Set();
    });
  });

  describe('More button and the real menu', () => {
    const more = () => host.querySelector('[data-bar-more]');
    const menu = () => document.getElementById('token-context-menu');
    const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

    function makeRealUi() {
      const mr = {
        state: {
          tokens: tokensSignal.value, isGM: () => true, widgetManager: { userId: '@me:m' },
          initiative: { order: [] }, map: { cell_px: 40 },
        },
      };
      const ui = makeUi();
      ui.mapRenderer.showTokenContextMenu = vi.fn((token, x, y, options) => showTokenContextMenu(mr, token, x, y, options));
      return ui;
    }

    afterEach(() => { document.querySelectorAll('.context-menu').forEach((m) => m.remove()); vi.restoreAllMocks(); });

    it('lifts the menu clear of the bar by its own height, and keeps it on screen', () => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(120);
      selectedTokenSignal.value = TOKEN.id;
      const ui = makeRealUi();
      render(h(TokenActionBar, { ui }), host);
      more().getBoundingClientRect = () => ({ left: 100, bottom: 520, top: 500, right: 160 });
      fireEvent.click(more());
      expect(menu().style.top).toBe('380px');
      document.querySelectorAll('.context-menu').forEach((m) => m.remove());
      more().getBoundingClientRect = () => ({ left: 100, bottom: 60, top: 40, right: 160 });
      fireEvent.click(more());
      expect(menu().style.top).toBe('8px');
    });

    it('says whether the menu is open with aria-expanded', async () => {
      selectedTokenSignal.value = TOKEN.id;
      render(h(TokenActionBar, { ui: makeRealUi() }), host);
      expect(more().getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(more());
      await act(async () => { await tick(); });
      expect(more().getAttribute('aria-expanded')).toBe('true');
      await act(async () => { menu().remove(); await tick(); });
      expect(more().getAttribute('aria-expanded')).toBe('false');
    });

    it('closes the menu on a second press instead of closing it and opening it again', async () => {
      selectedTokenSignal.value = TOKEN.id;
      const ui = makeRealUi();
      render(h(TokenActionBar, { ui }), host);
      fireEvent.click(more());
      await act(async () => { await tick(); });
      expect(menu()).not.toBeNull();
      fireEvent.mouseDown(more());
      fireEvent.click(more());
      await act(async () => { await tick(); });
      expect(menu()).toBeNull();
      expect(ui.mapRenderer.showTokenContextMenu).toHaveBeenCalledTimes(1);
    });

    it('opens again on the next press once it has been closed', async () => {
      selectedTokenSignal.value = TOKEN.id;
      const ui = makeRealUi();
      render(h(TokenActionBar, { ui }), host);
      fireEvent.click(more());
      await act(async () => { await tick(); });
      fireEvent.mouseDown(more());
      fireEvent.click(more());
      await act(async () => { await tick(); });
      fireEvent.mouseDown(more());
      fireEvent.click(more());
      expect(menu()).not.toBeNull();
    });

    it('gives focus back to More when Escape closes the menu', async () => {
      selectedTokenSignal.value = TOKEN.id;
      render(h(TokenActionBar, { ui: makeRealUi() }), host);
      fireEvent.click(more());
      await act(async () => { await tick(); });
      const item = menu().querySelector('[role="menuitem"]');
      item.focus();
      fireEvent.keyDown(item, { key: 'Escape' });
      expect(document.activeElement).toBe(more());
    });
  });
});
