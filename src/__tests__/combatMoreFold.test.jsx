/**
 * "Heal all" and "Clear conditions" left the GM tools panel and lived
 * only in the command palette. The GM finds them in the Combat tab,
 * inside a collapsed "More" fold, and players never see them.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { CombatTab } from '../ui/CombatTab.jsx';
import { initiativeSignal, tokensSignal } from '../state/signals.js';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  PointerSensor: {},
  KeyboardSensor: {},
  closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  sortableKeyboardCoordinates: vi.fn(),
  verticalListSortingStrategy: vi.fn(),
  horizontalListSortingStrategy: vi.fn(),
}));

afterEach(cleanup);

function mkUi({ isGM, active = true }) {
  const order = active ? [{ token_id: 't1', name: 'Aria', hp_current: 9, hp_max: 9 }] : [];
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      initiative: { active, round: 1, current_index: 0, order },
      tokens: new Map([['t1', { id: 't1', name: 'Aria' }]]),
      characters: new Map(),
      npcs: new Map(),
      settings: { systemConfig: {} },
    },
    _isMyCombatTurn: () => isGM,
    healAll: vi.fn(),
    clearAllConditions: vi.fn(),
    rollInitiative: vi.fn(),
  });
  initiativeSignal.value = ui.state.initiative;
  tokensSignal.value = ui.state.tokens;
  return ui;
}

const moreFold = (container) => [...container.querySelectorAll('details.form-section--advanced')]
  .find((d) => d.querySelector(':scope > summary')?.textContent === 'More');
const labels = (fold) => [...fold.querySelectorAll('button')].map((b) => b.textContent);

describe('Combat tab More fold', () => {
  it('holds Heal all and Clear conditions for the GM, collapsed', () => {
    const { container } = render(h(CombatTab, { ui: mkUi({ isGM: true }) }));
    const fold = moreFold(container);
    expect(fold).toBeTruthy();
    expect(fold.hasAttribute('open')).toBe(false);
    expect(labels(fold)).toEqual(['Heal all', 'Clear conditions']);
  });

  it('runs the same handlers the command palette runs', () => {
    const ui = mkUi({ isGM: true });
    const { container } = render(h(CombatTab, { ui }));
    const [heal, clear] = [...moreFold(container).querySelectorAll('button')];
    heal.click();
    expect(ui.healAll).toHaveBeenCalledTimes(1);
    clear.click();
    expect(ui.clearAllConditions).toHaveBeenCalledTimes(1);
  });

  it('is also there when no combat is running', () => {
    const { container } = render(h(CombatTab, { ui: mkUi({ isGM: true, active: false }) }));
    expect(labels(moreFold(container))).toEqual(['Heal all', 'Clear conditions']);
  });

  it('is hidden from players', () => {
    const { container } = render(h(CombatTab, { ui: mkUi({ isGM: false }) }));
    expect(moreFold(container)).toBeFalsy();
    expect(container.textContent).not.toMatch(/Heal all|Clear conditions/);
  });
});
