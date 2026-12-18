/**
 * Command palette: Cmd/Ctrl+K anywhere, or `/` outside a text field,
 * opens a fuzzy search across the commands you can run and every named
 * entity in the campaign. Each result routes to a contextual action
 * when picked.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'preact/test-utils';
import { showCommandPalette } from '../ui/command-palette.js';
import { VTT_EVENTS } from '../utils/constants.js';

function makeUi(overrides = {}) {
  return {
    state: {
      tokens:     new Map([['t1', { id: 't1', name: 'Goblin Boss' }]]),
      characters: new Map([['c1', { id: 'c1', name: 'Aragorn', inventory_ids: ['i1'] }]]),
      npcs:       new Map(),
      items:      new Map([['i1', { id: 'i1', name: 'Healing Potion' }]]),
      spells:     new Map(),
      handouts:   new Map(),
      pins:       new Map([['p1', { id: 'p1', label: 'Tavern', col: 3, row: 4 }]]),
    },
    mapRenderer: {
      panToToken: vi.fn(),
      setSelectedToken: vi.fn(),
      panTo: vi.fn(),
    },
    previewToken: vi.fn(),
    selectCharacterById: vi.fn(),
    selectNPCById: vi.fn(),
    showCharacterPreview: vi.fn(),
    showNPCPreview: vi.fn(),
    showItemPreview: vi.fn(),
    showSpellPreview: vi.fn(),
    showHandoutModal: vi.fn(),
    _toast: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { document.body.innerHTML = ''; });

describe('command palette', () => {
  it('opens a modal with an input and an empty-state list', () => {
    const ui = makeUi();
    showCommandPalette(ui);
    expect(document.getElementById('command-palette')).toBeTruthy();
    expect(document.getElementById('cp-input')).toBeTruthy();
  });

  it('leads with commands, then the campaign, before the user types', () => {
    const ui = makeUi();
    showCommandPalette(ui);
    const rows = [...document.querySelectorAll('.cp-row')];
    const kinds = rows.map((r) => r.querySelector('.cp-row__kind').textContent);
    // Verbs come first: a palette is opened to reach one.
    expect(kinds[0]).toBe('Command');
    // The four seeded nouns are all reachable behind them.
    for (const kind of ['Token', 'Character', 'Item', 'Pin']) {
      expect(kinds, kind).toContain(kind);
    }
  });

  it('filters results as the user types', async () => {
    const ui = makeUi();
    showCommandPalette(ui);
    const input = document.getElementById('cp-input');
    act(() => {
      input.value = 'aragorn';
      input.dispatchEvent(new Event('input'));
    });
    const rows = [...document.querySelectorAll('.cp-row__name')].map((r) => r.textContent);
    expect(rows).toContain('Aragorn');
    expect(rows.every((r) => !r.includes('Goblin'))).toBe(true);
  });

  it('Enter on a token result pans the map and opens the preview', () => {
    const ui = makeUi();
    showCommandPalette(ui);
    const input = document.getElementById('cp-input');
    act(() => {
      input.value = 'goblin';
      input.dispatchEvent(new Event('input'));
    });
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(ui.mapRenderer.panToToken).toHaveBeenCalledWith('t1');
    expect(ui.previewToken).toHaveBeenCalledWith('t1');
    expect(document.getElementById('command-palette')).toBeNull();
  });

  it('names the result and the cause when picking it fails', async () => {
    expectConsoleError(/CommandPalette/);
    const heard = [];
    const on = (e) => heard.push(e.detail.message);
    window.addEventListener(VTT_EVENTS.ERROR, on);
    const ui = makeUi({ showItemPreview: vi.fn(() => { throw new Error('Error: The item is gone'); }) });
    showCommandPalette(ui);
    const input = document.getElementById('cp-input');
    act(() => {
      input.value = 'potion';
      input.dispatchEvent(new Event('input'));
    });
    await act(async () => document.querySelector('.cp-row').click());
    window.removeEventListener(VTT_EVENTS.ERROR, on);
    expect(heard).toEqual(['Healing Potion failed: The item is gone.']);
  });

  it('clicking a result also commits the action', () => {
    const ui = makeUi();
    showCommandPalette(ui);
    const input = document.getElementById('cp-input');
    act(() => {
      input.value = 'goblin';
      input.dispatchEvent(new Event('input'));
    });
    act(() => document.querySelector('.cp-row').click());
    expect(ui.mapRenderer.panToToken).toHaveBeenCalledWith('t1');
  });

  it('offers commands even in an empty campaign, rather than an apology', () => {
    const ui = makeUi({
      state: {
        tokens: new Map(), characters: new Map(), npcs: new Map(),
        items: new Map(), spells: new Map(), handouts: new Map(), pins: new Map(),
      },
    });
    showCommandPalette(ui);
    const rows = [...document.querySelectorAll('.cp-row')];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.querySelector('.cp-row__kind').textContent === 'Command')).toBe(true);
    expect(document.body.textContent).not.toMatch(/nothing to search/i);
  });

  it('character results select the character into the sidebar sheet', () => {
    const ui = makeUi();
    showCommandPalette(ui);
    const input = document.getElementById('cp-input');
    act(() => {
      input.value = 'aragorn';
      input.dispatchEvent(new Event('input'));
    });
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(ui.selectCharacterById).toHaveBeenCalledWith('c1');
    expect(ui.showCharacterPreview).not.toHaveBeenCalled();
  });

  it('arrow keys move the active row', () => {
    const ui = makeUi();
    showCommandPalette(ui);
    const input = document.getElementById('cp-input');
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
    const active = document.querySelector('.cp-row--active');
    expect(active.dataset.index).toBe('1');
  });
});
