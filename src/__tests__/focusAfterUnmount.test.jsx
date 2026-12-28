/** A control that unmounts when pressed hands its focus to a nearby target, not to the page. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => h('div', null, props.children), verticalListSortingStrategy: vi.fn(), horizontalListSortingStrategy: vi.fn(),
}));

const { CombatInitiativeStrip } = await import('../ui/CombatInitiativeStrip.jsx');
const { NameCard } = await import('../ui/table/NameCard.jsx');
const { initiativeSignal, tokensSignal } = await import('../state/signals.js');

const ME = '@me:m';

afterEach(() => {
  cleanup();
  initiativeSignal.value = { active: false, order: [] };
  tokensSignal.value = new Map();
});

describe('the strip Roll button', () => {
  const mountStrip = (isGM) => {
    const order = [{ token_id: 't1', name: 'Mara', initiative: null }];
    const tokens = new Map([['t1', { id: 't1', name: 'Mara', owner_user_id: ME }]]);
    const ui = /** @type {any} */ ({
      state: {
        isGM: () => isGM, initiative: { active: true, round: 1, current_index: 0, order }, characters: new Map(), getCurrentCharacter: () => null, tokens, widgetManager: { userId: ME },
      },
      _isMyCombatTurn: () => false, rollMyInitiative: vi.fn(),
    });
    initiativeSignal.value = ui.state.initiative;
    tokensSignal.value = tokens;
    const view = render(h(CombatInitiativeStrip, { ui, Card: NameCard }));
    const rolled = () => act(() => {
      ui.state.initiative = { ...ui.state.initiative, order: [{ ...order[0], initiative: 14 }] };
      initiativeSignal.value = ui.state.initiative;
    });
    return { ...view, rolled };
  };

  it.each([['a player', false, '.combat-init-strip'], ['the GM', true, '.combat-init-strip__row']])('hands focus on once %s has rolled', (_who, isGM, target) => {
    const { container, getByRole, rolled } = mountStrip(isGM);
    getByRole('button', { name: 'Roll initiative for Mara' }).focus();
    rolled();
    expect(container.querySelector('[aria-label="Roll initiative for Mara"]')).toBeNull();
    expect(document.activeElement).toBe(container.querySelector(target));
  });

  it('leaves focus alone when it was somewhere else', () => {
    const { rolled } = mountStrip(false);
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    rolled();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });
});
