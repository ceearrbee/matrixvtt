/** The turn strip sorts along the way its rows lie: down the edge on a wide screen, along the foot of the map on a phone. */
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
  verticalListSortingStrategy: 'vertical', horizontalListSortingStrategy: 'horizontal',
}));

const { CombatInitiativeStrip } = await import('../ui/CombatInitiativeStrip.jsx');
const { initiativeSignal, tokensSignal } = await import('../state/signals.js');

function mount({ vertical, phone }) {
  vi.stubGlobal('matchMedia', (query) => ({ matches: phone && query.includes('max-width: 768px'), addEventListener() {}, removeEventListener() {} }));
  const order = [{ token_id: 't1', name: 'Mara' }];
  const ui = /** @type {any} */ ({
    state: { isGM: () => true, initiative: { active: true, round: 1, current_index: 0, order }, tokens: new Map([['t1', { id: 't1', name: 'Mara' }]]) },
    _isMyCombatTurn: () => true,
  });
  initiativeSignal.value = ui.state.initiative;
  tokensSignal.value = ui.state.tokens;
  render(h(CombatInitiativeStrip, { ui, vertical }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  strategies.length = 0;
});

describe('strip sorting strategy', () => {
  it('is vertical for the turn cards on a wide screen', () => {
    mount({ vertical: true, phone: false });
    expect(strategies.at(-1)).toBe('vertical');
  });

  it('is horizontal for the turn cards on a phone, where the rows lie along the foot', () => {
    mount({ vertical: true, phone: true });
    expect(strategies.at(-1)).toBe('horizontal');
  });

  it('is horizontal for Classic strip', () => {
    mount({ vertical: false, phone: false });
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
