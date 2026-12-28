import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';

vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = /** @type {any} */ (await importOriginal());
  return {
    ...actual,
    useSortable: vi.fn(() => ({
      attributes: { role: 'button', tabIndex: 0, 'aria-roledescription': 'sortable' },
      listeners: { onKeyDown: vi.fn(), onPointerDown: vi.fn() },
      setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false,
    })),
  };
});

import { InitiativeEntry } from '../ui/InitiativeEntry.jsx';

let host;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); });
afterEach(() => { render(null, host); host.remove(); });

function makeUi() {
  return /** @type {any} */ ({
    state: {
      tokens: new Map([
        ['t1', { id: 't1', name: 'Kael' }],
        ['t2', { id: 't2', name: 'Mira' }],
      ]),
      characters: new Map(), npcs: new Map(),
      initiative: { order: [{ token_id: 't1' }, { token_id: 't2' }], active: true, round: 1, current_index: 0 },
      isGM: () => true,
      settings: { systemConfig: {} },
      widgetManager: { userId: '@gm:s' },
    },
    reorderInitiative: vi.fn(),
    setInitiativeRoll: vi.fn(),
    removeFromInitiative: vi.fn(),
    previewToken: vi.fn(),
  });
}

const ENTRIES = [
  { token_id: 't1', name: 'Kael', initiative: 12, hp_current: 5, hp_max: 10 },
  { token_id: 't2', name: 'Mira', initiative: 8, hp_current: 5, hp_max: 10 },
];

function renderRows(ui) {
  render(h('div', { role: 'list' }, ENTRIES.map((entry, index) => h(InitiativeEntry, {
    key: entry.token_id, ui, entry, index, current_index: 0, isGM: true, myTurn: false,
    actionEconomy: [], getHPPercentage: () => 50, isExpanded: true, onExpand: () => {},
  }))), host);
}

describe('InitiativeEntry keyboard and screen reader behaviour', () => {
  it('keeps its own list item role and arrow-key reorder over the drag handle props', () => {
    const ui = makeUi();
    renderRows(ui);
    const row = host.querySelector('.ie[data-token-id="t1"]');
    expect(row.getAttribute('role')).toBe('listitem');
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(ui.reorderInitiative).toHaveBeenCalledWith(0, 1);
  });

  it('shows no hit points for a creature whose game has none', () => {
    renderRows(makeUi());
    expect(host.querySelectorAll('[role="meter"]')).toHaveLength(2);
    render(h(InitiativeEntry, {
      ui: makeUi(), entry: { token_id: 't1', name: 'Kael', initiative: 12 }, index: 0, current_index: 0, isGM: true,
      myTurn: false, actionEconomy: [], getHPPercentage: () => 0,
    }), host);
    expect(host.querySelector('[role="meter"]')).toBeNull();
    expect(host.textContent).not.toContain('?/?');
  });

  it('edits the initiative value through a labeled number field', () => {
    const ui = makeUi();
    renderRows(ui);
    const input = /** @type {HTMLInputElement} */ (host.querySelector('input[aria-label="Kael initiative"]'));
    expect(input.type).toBe('number');
    expect(host.querySelector('[contenteditable]')).toBeNull();
    input.focus();
    input.value = '';
    input.blur();
    expect(ui.setInitiativeRoll).not.toHaveBeenCalled();
    input.focus();
    input.value = '15';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(ui.setInitiativeRoll).toHaveBeenCalledWith(0, '15');
    expect(ui.reorderInitiative).not.toHaveBeenCalled();
  });

  it('remove names the combatant and moves focus to the next row', () => {
    const ui = makeUi();
    renderRows(ui);
    const remove = /** @type {HTMLButtonElement} */ (host.querySelector('.ie[data-token-id="t1"] .ie__remove'));
    expect(remove.getAttribute('aria-label')).toBe('Remove Kael from initiative');
    remove.focus();
    remove.click();
    expect(ui.removeFromInitiative).toHaveBeenCalledWith('t1');
    expect(document.activeElement).toBe(host.querySelector('.ie[data-token-id="t2"]'));
  });
});
