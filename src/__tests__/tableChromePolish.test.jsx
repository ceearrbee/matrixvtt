/**
 * Small defects in the Table look's chrome: one invite prompt, a Start
 * combat button with no icon, a Player view label that fits one line,
 * valid table markup in the help window, and named composer chips.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => h('div', null, props.children), horizontalListSortingStrategy: vi.fn(), verticalListSortingStrategy: vi.fn(),
}));
vi.mock('../ui/KnockRequests.jsx', () => ({ KnockRequests: () => null }));

const { TurnCards } = await import('../ui/table/TurnCards.jsx');
const { InitiativeBar } = await import('../ui/InitiativeBar.jsx');
const { NameCard } = await import('../ui/table/NameCard.jsx');
const { ViewAsPlayerToggle } = await import('../ui/ViewAsPlayerToggle.jsx');
const { showKeyboardHelp } = await import('../ui/keyboard-help.js');
const { DiceBar } = await import('../ui/DiceBar.jsx');
const { roomMembersSignal, charactersSignal, initiativeSignal } = await import('../state/signals.js');
const { speakAsSignal, chatModeSignal } = await import('../state/ui-signals.js');

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  roomMembersSignal.value = [];
  charactersSignal.value = new Map();
  initiativeSignal.value = { active: false, order: [] };
});

describe('invite prompt', () => {
  it('a GM alone in the room gets no Free seats card beside the toolbar', () => {
    roomMembersSignal.value = [{ userId: '@gm:m' }];
    const ui = /** @type {any} */ ({ state: { isGM: () => true, settings: {}, initiative: { active: false } } });
    const { container } = render(h(TurnCards, { ui }));
    expect(container.querySelector('.free-seats')).toBeNull();
    expect(container.textContent).not.toContain('Free seats');
  });
});

describe('Start combat button', () => {
  it('is one line of words, with no icon at that size', () => {
    const ui = /** @type {any} */ ({
      state: { isGM: () => true, initiative: { active: false }, map: {}, tokens: new Map() }, rollInitiative: vi.fn(),
    });
    const { container } = render(h(InitiativeBar, { ui }));
    const button = container.querySelector('#start-combat-btn');
    expect(button.querySelector('svg')).toBeNull();
    expect(button.textContent).toBe('Start combat');
  });
});

describe('Start combat in the edge folder', () => {
  const gm = () => /** @type {any} */ ({
    state: { isGM: () => true, initiative: { active: false }, map: {}, tokens: new Map() }, rollInitiative: vi.fn(),
  });

  it('leaves the turn cards when the folder holds it, and stays there on a phone', () => {
    expect(render(h(InitiativeBar, { ui: gm(), inFolder: true })).container.querySelector('#start-combat-btn')).toBeNull();
    expect(render(h(InitiativeBar, { ui: gm() })).container.querySelector('#start-combat-btn')).not.toBeNull();
  });

  it('leaves Previous turn and End combat to the folder in a fight, and keeps them on a phone', () => {
    const ui = /** @type {any} */ ({
      state: { isGM: () => true, initiative: { active: true, order: [], current_index: 0 }, map: {}, tokens: new Map() },
    });
    initiativeSignal.value = ui.state.initiative;
    expect(render(h(InitiativeBar, { ui, Card: NameCard, inFolder: true })).container.querySelector('.combat-init-strip__actions')).toBeNull();
    expect(render(h(InitiativeBar, { ui, Card: NameCard })).container.querySelector('.combat-init-strip__actions')).not.toBeNull();
  });
});

describe('Player view button', () => {
  it('shows a label short enough for one line, and names the button the same', () => {
    const { container } = render(h(ViewAsPlayerToggle, { labels: true }));
    const button = container.querySelector('#view-as-player');
    expect(button.querySelector('.dtb-btn__label').textContent).toBe('Player view');
    expect(button.getAttribute('aria-label')).toBe('Player view');
  });
});

describe('keyboard help table', () => {
  it('puts every row inside a tbody', () => {
    showKeyboardHelp({ isGM: true });
    const rows = [...document.querySelectorAll('tr')];
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.every((row) => row.parentElement.tagName === 'TBODY')).toBe(true);
  });
});

describe('composer chips', () => {
  beforeEach(() => { chatModeSignal.value = 'say'; speakAsSignal.value = ''; });

  const bar = () => {
    const ui = /** @type {any} */ ({
      state: {
        isGM: () => false,
        tokens: new Map([['t1', { id: 't1', name: 'Pip Harker, lookout', owner_user_id: '@me:hs' }]]),
        characters: new Map(),
        settings: { systemConfig: { rolls: {} } },
      },
      widgetManager: { userId: '@me:hs', isAppClient: true },
      _latestDiceResult: '', sendChatMessage: vi.fn(), setSpeakAs: vi.fn(), rollDice: vi.fn(),
    });
    return render(h(DiceBar, { ui })).container;
  };

  it('the speaker chip says what it does before anyone is picked', () => {
    const chip = bar().querySelector('[data-persona-chip]');
    expect(chip.textContent).toBe('Speak as…');
    expect(chip.getAttribute('aria-label')).toBe('Speak as a character');
  });

  it('the speaker chip names the character without the role', () => {
    speakAsSignal.value = 't1';
    const chip = bar().querySelector('[data-persona-chip]');
    expect(chip.textContent).toBe('Pip Harker');
    expect(chip.getAttribute('aria-label')).toBe('Speaking as Pip Harker, change');
  });

  it('the long post button shows its words next to the pencil', () => {
    const button = bar().querySelector('.long-post-btn');
    expect(button.textContent).toContain('Long post');
    expect(button.getAttribute('aria-label')).toBeTruthy();
    expect(button.getAttribute('title')).toBeTruthy();
  });

  it('the help button keeps a name and a tooltip', () => {
    const help = bar().querySelector('.help-icon');
    expect(help.getAttribute('aria-label')).toBeTruthy();
    expect(help.getAttribute('title')).toBeTruthy();
  });
});
