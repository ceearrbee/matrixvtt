/** The GM's standing screen: the selected creature, maps and handouts, notes, and dragging past it. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, waitFor, within, act } from '@testing-library/preact';
import { Seat } from '../ui/table/Seat.jsx';
import {
  charactersSignal, npcsSignal, tokensSignal, initiativeSignal, fogSignal, roomMapIdSignal, previewMapIdSignal,
} from '../state/signals.js';
import { PAGE_VISIBILITY } from '../utils/constants.js';
import { FOG_MODES } from '../utils/ui-constants.js';

const RULESET = JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/dnd5e.json`, 'utf8'));
const RAT = { id: 'n-1', type: 'npc', name: 'Cellar rat', hp_current: 3, hp_max: 3, attributes: { str: 4 }, notes: 'Bites when **cornered**.', actions: [{ name: 'Bite', attack_bonus: 4, damage: '1d4' }] };
const MARA = { id: 'c-1', type: 'pc', name: 'Mara', player_user_id: '@mara:m', hp_current: 9, hp_max: 12, actions: [{ name: 'Axe', attack_bonus: 5, damage: '1d8' }] };
const PAGES = [
  { id: 'p-gm', title: 'Under the stone', body: 'Old *gnomish* marks', visibility: PAGE_VISIBILITY.GM },
  { id: 'p-mine', title: 'My plan', body: '', visibility: PAGE_VISIBILITY.PRIVATE, author: '@gm:m' },
  { id: 'p-theirs', title: 'Diary of Mara', body: '', visibility: PAGE_VISIBILITY.PRIVATE, author: '@mara:m' },
  { id: 'p-all', title: 'House rules', body: '', visibility: PAGE_VISIBILITY.PLAYERS },
];

function mount({ isGM = true, selected = null, roomMap = 'm-1', preview = null, conditions = [] } = {}) {
  const byId = (list) => new Map(list.map((e) => [e.id, e]));
  const tokens = byId([{ id: 't-rat', sheet_id: 'n-1', map_id: 'm-1', conditions }, { id: 't-mara', sheet_id: 'c-1', map_id: 'm-1', owner_user_id: '@mara:m' }]);
  charactersSignal.value = byId([MARA]);
  npcsSignal.value = byId([RAT]);
  tokensSignal.value = tokens;
  roomMapIdSignal.value = roomMap;
  previewMapIdSignal.value = preview;
  fogSignal.value = new Map([['m-1', { mode: FOG_MODES.VISIBLE, revealed: [] }]]);
  const me = isGM ? '@gm:m' : '@mara:m';
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => isGM, tokens, characters: charactersSignal.value, npcs: npcsSignal.value, items: new Map(), spells: new Map(),
      maps: byId([{ id: 'm-1', name: 'The Old Cellar' }, { id: 'm-2', name: 'The drains' }]), map: { id: 'm-1' },
      handouts: byId([{ id: 'h-1', title: 'Letter', content: 'Dear all' }, { id: 'h-2', title: 'Seal', visible_to_players: true }]),
      pages: byId(PAGES), powerLevels: { users: isGM ? { [me]: 100 } : {} }, userId: me, fog: {},
      selectedToken: selected, selectedNPCId: null,
      getCurrentCharacter: () => charactersSignal.value.get(tokens.get(selected)?.sheet_id) ?? null,
      canEditEntity: (c) => isGM || c.player_user_id === me, widgetManager: { userId: me },
      settings: { systemConfig: { ...RULESET, cards: { ...RULESET.cards, conditions: [{ condition: 'stunned', reason: 'Stunned' }] } } },
      switchMap: vi.fn(async () => {}), previewMap: vi.fn(), updateHandout: vi.fn(async () => {}),
    },
    widgetManager: { userId: me }, chat: { announceMessage: vi.fn(async () => true) }, _log: vi.fn(), _toast: vi.fn(),
    _isMyCombatTurn: () => false, rollDice: vi.fn(), switchTab: vi.fn(), openMapsPanel: vi.fn(), showHandoutForm: vi.fn(),
    showPageForm: vi.fn(), openDoc: vi.fn(), _showAttackModal: vi.fn(), rollAttributeCheck: vi.fn(), selectNPCById: vi.fn(),
  });
  const view = render(h(Seat, { ui }));
  const paper = (name) => within(view.getByRole('region', { name }));
  const row = (name) => within(view.getByText(name).closest('li'));
  return { ui, ...view, paper, row };
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  charactersSignal.value = new Map(); npcsSignal.value = new Map(); tokensSignal.value = new Map(); fogSignal.value = new Map();
  roomMapIdSignal.value = null; previewMapIdSignal.value = null;
  initiativeSignal.value = { active: false, order: [] };
});

describe('who gets the screen', () => {
  it('gives a player no screen, and nothing that lies behind it', () => {
    const { container } = mount({ isGM: false });
    expect(container.querySelector('.gm-screen')).toBeNull();
    for (const secret of ['Cellar rat', 'The drains', 'Letter', 'Under the stone', 'Put down']) {
      expect(container.textContent).not.toContain(secret);
    }
  });
});

describe('the selected creature', () => {
  it('lies on the first paper with its actions and its notes', () => {
    const { ui, paper } = mount({ selected: 't-rat' });
    const sheet = paper('Sheet of Cellar rat');
    expect(sheet.getByText('Bites when cornered.')).toBeTruthy();
    fireEvent.click(sheet.getByRole('button', { name: /^Bite/ }));
    expect(ui._showAttackModal).toHaveBeenCalledWith('t-rat', expect.objectContaining({ name: 'Bite' }));
  });

  it('asks for a second press when a condition holds the action back', () => {
    const condition = 'stunned';
    const reason = 'Stunned';
    const { ui, getByRole } = mount({ selected: 't-rat', conditions: [condition] });
    const bite = () => getByRole('button', { name: /^Bite/ });
    fireEvent.click(bite());
    expect(ui._showAttackModal).not.toHaveBeenCalled();
    expect(bite().textContent).toContain(`${reason}. Press again to play anyway.`);
    fireEvent.click(bite());
    expect(ui._showAttackModal).toHaveBeenCalledWith('t-rat', expect.objectContaining({ note: 'played anyway' }));
  });

  it('rolls the checks of a creature from its numbers', () => {
    const { ui, paper } = mount({ selected: 't-rat' });
    fireEvent.click(within(paper('Sheet of Cellar rat').getByRole('group', { name: 'Checks' })).getAllByRole('button')[0]);
    expect(ui.rollAttributeCheck).toHaveBeenCalledWith(expect.any(String), 4, expect.objectContaining({ name: 'Cellar rat' }), '');
  });

  it('leaves the actions of a player to that player', () => {
    const { queryByRole, getByText } = mount({ selected: 't-mara' });
    expect(queryByRole('button', { name: /^Axe/ })).toBeNull();
    expect(getByText('Run by its player.')).toBeTruthy();
  });
});

describe('maps', () => {
  it('puts the open map away', () => {
    const { ui, row } = mount();
    expect(row('The Old Cellar').getByText('Everyone sees it')).toBeTruthy();
    fireEvent.click(row('The Old Cellar').getByRole('button', { name: 'Put away The Old Cellar' }));
    expect(ui.state.switchMap).toHaveBeenCalledWith(null);
  });

  it('opens another map for the GM alone, then for everyone', () => {
    const { ui, row } = mount();
    expect(row('The drains').getByText('In fog')).toBeTruthy();
    fireEvent.click(row('The drains').getByRole('button', { name: 'Look at The drains' }));
    expect(ui.state.previewMap).toHaveBeenCalledWith('m-2');
    expect(ui.state.switchMap).not.toHaveBeenCalled();
    fireEvent.click(row('The drains').getByRole('button', { name: 'Put down The drains' }));
    expect(ui.state.switchMap).toHaveBeenCalledWith('m-2');
  });

  it('keeps focus on the button that Look turns into', () => {
    const { row } = mount();
    const look = row('The drains').getByRole('button', { name: 'Look at The drains' });
    look.focus();
    act(() => { previewMapIdSignal.value = 'm-2'; });
    expect(document.activeElement).toBe(row('The drains').getByRole('button', { name: 'Stop looking at The drains' }));
  });

  it('closes a map the GM is looking at', () => {
    const { ui, row } = mount({ preview: 'm-2' });
    expect(row('The drains').getByText('Only you see it')).toBeTruthy();
    fireEvent.click(row('The drains').getByRole('button', { name: 'Stop looking at The drains' }));
    expect(ui.state.previewMap).toHaveBeenCalledWith(null);
  });
});

describe('handouts', () => {
  it('shows one to everyone and names it in the story', async () => {
    const { ui, row } = mount();
    expect(row('Letter').getByText('Hidden from players')).toBeTruthy();
    fireEvent.click(row('Letter').getByRole('button', { name: 'Show Letter' }));
    expect(ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ visible_to_players: true, content: 'Dear all' }));
    await waitFor(() => expect(ui.chat.announceMessage).toHaveBeenCalledWith('The GM shows [[Letter]].'));
  });

  it('takes one back without a word', async () => {
    const { ui, row } = mount();
    fireEvent.click(row('Seal').getByRole('button', { name: 'Take back Seal' }));
    await waitFor(() => expect(ui.state.updateHandout).toHaveBeenCalledWith('h-2', expect.objectContaining({ visible_to_players: false })));
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
  });

  it('says nothing in the story when the change is refused', async () => {
    const { ui, row } = mount();
    expectConsoleError('[ErrorNotification] [state_write] Could not show this handout');
    expectConsoleError('[ErrorNotification] Original error: Error: no');
    ui.state.updateHandout.mockRejectedValue(new Error('no'));
    fireEvent.click(row('Letter').getByRole('button', { name: 'Show Letter' }));
    await waitFor(() => expect(ui.state.updateHandout).toHaveBeenCalled());
    await Promise.resolve();
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
  });
});

describe('dragging past the screen', () => {
  const dataTransfer = () => ({ setData: vi.fn(), dropEffect: '', effectAllowed: '' });
  const drag = (view, name, target) => {
    const li = view.getByText(name).closest('li');
    fireEvent.dragStart(li, { dataTransfer: dataTransfer() });
    target(view.container).dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    fireEvent.dragEnd(li, { dataTransfer: dataTransfer() });
  };

  // The places the stylesheet marks as "let go here to show everyone".
  const place = (cls, attrs = {}) => {
    const el = document.createElement('div');
    el.className = cls;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.body.appendChild(el);
    return () => el;
  };

  it('shows a handout and puts a map down when dropped on the map', () => {
    const view = mount();
    const map = place('almanac-map');
    drag(view, 'Letter', map);
    expect(view.ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ visible_to_players: true }));
    drag(view, 'The drains', map);
    expect(view.ui.state.switchMap).toHaveBeenCalledWith('m-2');
  });

  it('shows a paper dropped on the open notebook but not on a closed one', () => {
    const view = mount();
    drag(view, 'Letter', place('notebook', { 'data-open': 'false' }));
    expect(view.ui.state.updateHandout).not.toHaveBeenCalled();
    drag(view, 'Letter', place('notebook', { 'data-open': 'true' }));
    expect(view.ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ visible_to_players: true }));
  });

  it('shows nothing when the paper is let go past the screen but off every marked place', () => {
    const view = mount();
    drag(view, 'Letter', () => document.body);
    drag(view, 'The drains', () => document.body);
    expect(view.ui.state.updateHandout).not.toHaveBeenCalled();
    expect(view.ui.state.switchMap).not.toHaveBeenCalled();
  });

  it('does nothing when the paper is dropped behind the screen', () => {
    const view = mount();
    drag(view, 'Letter', (c) => c.querySelector('.gm-screen'));
    expect(view.ui.state.updateHandout).not.toHaveBeenCalled();
  });

  it('leaves what everyone sees already where it is', () => {
    const { getByText } = mount();
    for (const name of ['Seal', 'The Old Cellar']) expect(getByText(name).closest('li').getAttribute('draggable')).toBeNull();
  });
});

describe('notes', () => {
  it('lists the notes of the GM, with plain text under each', () => {
    const { ui, paper } = mount();
    const notes = paper('Notes');
    expect(notes.getByText('Old gnomish marks')).toBeTruthy();
    expect(notes.getByText('My plan')).toBeTruthy();
    expect(notes.queryByText('Diary of Mara')).toBeNull();
    expect(notes.queryByText('House rules')).toBeNull();
    fireEvent.click(notes.getByRole('button', { name: 'Under the stone' }));
    expect(ui.openDoc).toHaveBeenCalledWith('page', 'p-gm');
    fireEvent.click(notes.getByRole('button', { name: 'Write a note' }));
    expect(ui.showPageForm).toHaveBeenCalled();
  });
});
