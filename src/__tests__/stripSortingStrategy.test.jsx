/** The turn strip sorts sideways, because its rows lie side by side in both looks. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

const strategies = [];
vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => { strategies.push(props.strategy); return h('div', null, props.children); },
  horizontalListSortingStrategy: 'horizontal',
}));

const { CombatInitiativeStrip } = await import('../ui/CombatInitiativeStrip.jsx');
const { NameCard } = await import('../ui/table/NameCard.jsx');
const { initiativeSignal, tokensSignal } = await import('../state/signals.js');

function mount(Card) {
  const order = [{ token_id: 't1', name: 'Mara' }];
  const ui = /** @type {any} */ ({
    state: { isGM: () => true, initiative: { active: true, round: 1, current_index: 0, order }, tokens: new Map([['t1', { id: 't1', name: 'Mara' }]]) },
    _isMyCombatTurn: () => true,
  });
  initiativeSignal.value = ui.state.initiative;
  tokensSignal.value = ui.state.tokens;
  render(h(CombatInitiativeStrip, { ui, Card }));
}

afterEach(() => {
  cleanup();
  strategies.length = 0;
});

describe('strip sorting strategy', () => {
  it.each([['name cards', NameCard], ['plain rows', null]])('is horizontal with %s', (_, Card) => {
    mount(Card);
    expect(strategies.at(-1)).toBe('horizontal');
  });
});

describe('hold to drag on a phone', () => {
  it('stops the row from selecting text while a finger holds it', () => {
    const css = readFileSync(`${process.cwd()}/src/ui/table/phone.css`, 'utf8');
    const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, sel]) => sel.includes('.combat-init-strip__row[tabindex]'));
    expect(rule?.[2]).toMatch(/user-select:\s*none/);
  });
});
