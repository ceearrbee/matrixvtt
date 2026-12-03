/**
 * CombatInitiativeStrip - horizontal turn-order strip pinned beneath
 * the map in Combat mode. Each combatant: color dot + name + HP. The
 * active combatant gets a highlight. GM sees an "End Turn" button.
 *
 * Pure presentation - pulls from `initiativeSignal` / `tokensSignal`.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { CombatInitiativeStrip } from '../ui/CombatInitiativeStrip.jsx';

// dnd-kit is stubbed, as in the other initiative tests; drag needs a
// real pointer harness, so these tests cover the keyboard path.
vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  PointerSensor: {},
  closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  horizontalListSortingStrategy: vi.fn(),
}));
import { initiativeSignal, tokensSignal } from '../state/signals.js';

function makeUi({ isGM = true } = {}) {
  const order = [
    { token_id: 'tok-a', name: 'Aria', hp_current: 28, hp_max: 40, initiative: 18 },
    { token_id: 'tok-b', name: 'Goblin', hp_current: 4, hp_max: 7, initiative: 11 },
  ];
  return {
    state: {
      isGM: () => isGM,
      initiative: { active: true, round: 3, current_index: 0, order },
      tokens: new Map([
        ['tok-a', { id: 'tok-a', name: 'Aria', color: '#185FA5' }],
        ['tok-b', { id: 'tok-b', name: 'Goblin', color: '#993C1D' }],
      ]),
    },
    nextTurn: vi.fn(),
    prevTurn: vi.fn(),
    reorderInitiative: vi.fn(),
  };
}

describe('CombatInitiativeStrip', () => {
  beforeEach(() => {
    initiativeSignal.value = {
      active: true, round: 3, current_index: 0,
      order: [
        { token_id: 'tok-a', name: 'Aria', hp_current: 28, hp_max: 40 },
        { token_id: 'tok-b', name: 'Goblin', hp_current: 4, hp_max: 7 },
      ],
    };
    tokensSignal.value = new Map();
  });
  afterEach(() => { cleanup(); });

  it('renders one row per combatant', () => {
    const { container } = render(h(CombatInitiativeStrip, { ui: makeUi() }));
    expect(container.querySelectorAll('.combat-init-strip__row').length).toBe(2);
  });

  it('marks the active combatant with data-current', () => {
    const { container } = render(h(CombatInitiativeStrip, { ui: makeUi() }));
    const rows = container.querySelectorAll('.combat-init-strip__row');
    expect(rows[0].getAttribute('data-current')).toBe('true');
    expect(rows[1].getAttribute('data-current')).toBe('false');
  });

  it('shows HP fraction per row', () => {
    const { container } = render(h(CombatInitiativeStrip, { ui: makeUi() }));
    expect(container.textContent).toContain('28/40');
    expect(container.textContent).toContain('4/7');
  });

  it('GM sees an End Turn button that calls ui.endTurn()', () => {
    const ui = makeUi({ isGM: true });
    const { container } = render(h(CombatInitiativeStrip, { ui }));
    const btn = container.querySelector('[data-action="end-turn"]');
    expect(btn).not.toBeNull();
    fireEvent.click(btn);
    expect(ui.nextTurn).toHaveBeenCalled();
  });

  it('non-GMs do NOT see End Turn unless it is their token', () => {
    const ui = makeUi({ isGM: false });
    ui._isMyCombatTurn = () => false;
    const { container } = render(h(CombatInitiativeStrip, { ui }));
    expect(container.querySelector('[data-action="end-turn"]')).toBeNull();
  });

  it('renders nothing when combat is not active', () => {
    const ui = makeUi();
    ui.state.initiative = { active: false, round: 0, current_index: 0, order: [] };
    const { container } = render(h(CombatInitiativeStrip, { ui }));
    expect(container.querySelector('.combat-init-strip')).toBeNull();
  });

  it('lets the GM move a combatant later with an arrow key', () => {
    const ui = makeUi({ isGM: true });
    const { container } = render(h(CombatInitiativeStrip, { ui }));
    const first = container.querySelectorAll('.combat-init-strip__row')[0];
    expect(first.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(ui.reorderInitiative).toHaveBeenCalledWith(0, 1);
  });

  it('lets the GM move a combatant earlier with an arrow key', () => {
    const ui = makeUi({ isGM: true });
    const { container } = render(h(CombatInitiativeStrip, { ui }));
    const second = container.querySelectorAll('.combat-init-strip__row')[1];
    fireEvent.keyDown(second, { key: 'ArrowLeft' });
    expect(ui.reorderInitiative).toHaveBeenCalledWith(1, 0);
  });

  it('tells the GM how to reorder', () => {
    const { container } = render(h(CombatInitiativeStrip, { ui: makeUi({ isGM: true }) }));
    const row = container.querySelector('.combat-init-strip__row');
    const hint = container.querySelector(`#${row.getAttribute('aria-describedby')}`);
    expect(hint.textContent).toMatch(/drag or use the arrow keys/i);
  });

  it('gives players no reorder', () => {
    const ui = makeUi({ isGM: false });
    ui._isMyCombatTurn = () => false;
    const { container } = render(h(CombatInitiativeStrip, { ui }));
    const first = container.querySelectorAll('.combat-init-strip__row')[0];
    expect(first.hasAttribute('tabindex')).toBe(false);
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(ui.reorderInitiative).not.toHaveBeenCalled();
  });

  it('GM sees a Previous turn button that calls ui.prevTurn(), while players do not', () => {
    const gmUi = makeUi({ isGM: true });
    const gmView = render(h(CombatInitiativeStrip, { ui: gmUi }));
    const prevBtn = gmView.container.querySelector('[data-action="prev-turn"]');
    expect(prevBtn).not.toBeNull();
    expect(prevBtn.textContent).toBe('Previous turn');
    fireEvent.click(prevBtn);
    expect(gmUi.prevTurn).toHaveBeenCalledTimes(1);
    cleanup();

    const playerUi = makeUi({ isGM: false });
    playerUi._isMyCombatTurn = () => true;
    const playerView = render(h(CombatInitiativeStrip, { ui: playerUi }));
    expect(playerView.container.querySelector('[data-action="prev-turn"]')).toBeNull();
    expect(playerView.container.querySelector('[data-action="end-turn"]')).not.toBeNull();
  });
});
