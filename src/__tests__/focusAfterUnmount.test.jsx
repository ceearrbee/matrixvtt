/** A control that unmounts when pressed hands its focus to a nearby target, not to the page. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => h('div', null, props.children), verticalListSortingStrategy: vi.fn(), horizontalListSortingStrategy: vi.fn(),
}));

const { Seat } = await import('../ui/table/Seat.jsx');
const { CombatInitiativeStrip } = await import('../ui/CombatInitiativeStrip.jsx');
const { charactersSignal, initiativeSignal, tokensSignal, roomMembersSignal } = await import('../state/signals.js');

const ME = '@me:m';

function Place({ ui }) {
  const [watching, setWatching] = useState(false);
  return h(Seat, { ui, watching, onWatching: setWatching });
}

function mountSeat() {
  roomMembersSignal.value = [{ userId: ME }];
  charactersSignal.value = new Map();
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => false, map: null, roomMembers: [{ userId: ME }], tokens: new Map(), characters: new Map(), npcs: new Map(), items: new Map(), spells: new Map(),
      maps: new Map(), handouts: new Map(), pages: new Map(), fog: {}, selectedToken: null, getCurrentCharacter: () => null,
      canEditEntity: () => false, widgetManager: { userId: ME }, powerLevels: {},
      settings: { system: 'dnd5e', systemConfig: {} }, yjs: { settingsMap: new Map([['', {}]]) },
    },
    widgetManager: { userId: ME }, activityLog: [], _isMyCombatTurn: () => false, _toast: vi.fn(), switchTab: vi.fn(), showCharacterWizard: vi.fn(), claimCharacter: vi.fn(),
  });
  return render(h(Place, { ui }));
}

afterEach(() => {
  cleanup();
  charactersSignal.value = new Map();
  roomMembersSignal.value = [];
  initiativeSignal.value = { active: false, order: [] };
  tokensSignal.value = new Map();
});

describe('the cards a player picks from', () => {
  it('Just watch leaves focus on Choose a character', () => {
    const { getByRole } = mountSeat();
    const watch = getByRole('button', { name: /^Just watch/ });
    watch.focus();
    fireEvent.click(watch);
    expect(document.activeElement).toBe(getByRole('button', { name: 'Choose a character' }));
  });

  it('Choose a character leaves focus on the first card', () => {
    const { getByRole } = mountSeat();
    fireEvent.click(getByRole('button', { name: /^Just watch/ }));
    const choose = getByRole('button', { name: 'Choose a character' });
    choose.focus();
    fireEvent.click(choose);
    expect(document.activeElement?.classList.contains('pick-card')).toBe(true);
  });

  it('does not take focus when the cards first appear', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    mountSeat();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('leaves focus alone when the player is elsewhere', () => {
    const { getByRole } = mountSeat();
    const composer = document.createElement('textarea');
    document.body.appendChild(composer);
    composer.focus();
    fireEvent.click(getByRole('button', { name: /^Just watch/ }));
    expect(document.activeElement).toBe(composer);
    composer.remove();
  });
});

describe('the strip Roll button', () => {
  const mountStrip = (isGM) => {
    const order = [{ token_id: 't1', name: 'Mara', initiative: null }];
    const tokens = new Map([['t1', { id: 't1', name: 'Mara', owner_user_id: ME }]]);
    const ui = /** @type {any} */ ({
      state: { isGM: () => isGM, initiative: { active: true, round: 1, current_index: 0, order }, tokens, widgetManager: { userId: ME } },
      _isMyCombatTurn: () => false, rollMyInitiative: vi.fn(),
    });
    initiativeSignal.value = ui.state.initiative;
    tokensSignal.value = tokens;
    const view = render(h(CombatInitiativeStrip, { ui, vertical: true }));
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
