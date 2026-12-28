/** The GM's folder of maps and handouts and the pad of notes, opened from the shelf, and dragging out of them. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, waitFor, within, act } from '@testing-library/preact';
import { OpenedThing } from '../ui/table/OpenThing.jsx';
import { THING } from '../ui/table/things.js';
import { fogSignal, roomMapIdSignal, previewMapIdSignal } from '../state/signals.js';
import { PAGE_VISIBILITY } from '../utils/constants.js';
import { FOG_MODES } from '../utils/ui-constants.js';

const PAGES = [
  { id: 'p-gm', title: 'Under the stone', body: 'Old *gnomish* marks', visibility: PAGE_VISIBILITY.GM },
  { id: 'p-mine', title: 'My plan', body: '', visibility: PAGE_VISIBILITY.PRIVATE, author: '@gm:m' },
  { id: 'p-theirs', title: 'Diary of Mara', body: '', visibility: PAGE_VISIBILITY.PRIVATE, author: '@mara:m' },
  { id: 'p-all', title: 'House rules', body: '', visibility: PAGE_VISIBILITY.PLAYERS },
];

function mount(thing, { preview = null } = {}) {
  const byId = (list) => new Map(list.map((e) => [e.id, e]));
  roomMapIdSignal.value = 'm-1';
  previewMapIdSignal.value = preview;
  fogSignal.value = new Map([['m-1', { mode: FOG_MODES.VISIBLE, revealed: [] }]]);
  const me = '@gm:m';
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => true, tokens: new Map(), characters: new Map(), npcs: new Map(),
      maps: byId([{ id: 'm-1', name: 'The Old Cellar' }, { id: 'm-2', name: 'The drains' }]), map: { id: 'm-1' },
      handouts: byId([{ id: 'h-1', title: 'Letter', content: 'Dear all' }, { id: 'h-2', title: 'Seal', visible_to_players: true }]),
      pages: byId(PAGES), powerLevels: { users: { [me]: 100 } }, userId: me, settings: {},
      widgetManager: { userId: me }, switchMap: vi.fn(async () => {}), previewMap: vi.fn(), updateHandout: vi.fn(async () => {}),
    },
    widgetManager: { userId: me }, chat: { announceMessage: vi.fn(async () => true) }, _log: vi.fn(), _toast: vi.fn(),
    openMapsPanel: vi.fn(), showHandoutForm: vi.fn(), showPageForm: vi.fn(), openDoc: vi.fn(),
  });
  const view = render(h(OpenedThing, { ui, thing, onClose: vi.fn() }));
  const paper = (name) => within(view.getByRole('region', { name }));
  const row = (name) => within(view.getByText(name).closest('li'));
  return { ui, ...view, paper, row };
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  fogSignal.value = new Map();
  roomMapIdSignal.value = null; previewMapIdSignal.value = null;
});

describe('maps', () => {
  it('puts the open map away', () => {
    const { ui, row } = mount(THING.MAPS);
    expect(row('The Old Cellar').getByText('Everyone sees it')).toBeTruthy();
    fireEvent.click(row('The Old Cellar').getByRole('button', { name: 'Put away The Old Cellar' }));
    expect(ui.state.switchMap).toHaveBeenCalledWith(null);
  });

  it('opens another map for the GM alone, then for everyone', () => {
    const { ui, row } = mount(THING.MAPS);
    expect(row('The drains').getByText('In fog')).toBeTruthy();
    fireEvent.click(row('The drains').getByRole('button', { name: 'Look at The drains' }));
    expect(ui.state.previewMap).toHaveBeenCalledWith('m-2');
    expect(ui.state.switchMap).not.toHaveBeenCalled();
    fireEvent.click(row('The drains').getByRole('button', { name: 'Put down The drains' }));
    expect(ui.state.switchMap).toHaveBeenCalledWith('m-2');
  });

  it('keeps focus on the button that Look turns into', () => {
    const { row } = mount(THING.MAPS);
    const look = row('The drains').getByRole('button', { name: 'Look at The drains' });
    look.focus();
    act(() => { previewMapIdSignal.value = 'm-2'; });
    expect(document.activeElement).toBe(row('The drains').getByRole('button', { name: 'Stop looking at The drains' }));
  });

  it('closes a map the GM is looking at', () => {
    const { ui, row } = mount(THING.MAPS, { preview: 'm-2' });
    expect(row('The drains').getByText('Only you see it')).toBeTruthy();
    fireEvent.click(row('The drains').getByRole('button', { name: 'Stop looking at The drains' }));
    expect(ui.state.previewMap).toHaveBeenCalledWith(null);
  });
});

describe('handouts', () => {
  it('shows one to everyone and names it in the story', async () => {
    const { ui, row } = mount(THING.MAPS);
    expect(row('Letter').getByText('Hidden from players')).toBeTruthy();
    fireEvent.click(row('Letter').getByRole('button', { name: 'Show Letter' }));
    expect(ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ visible_to_players: true, content: 'Dear all' }));
    await waitFor(() => expect(ui.chat.announceMessage).toHaveBeenCalledWith('The GM shows [[Letter]].'));
  });

  it('takes one back without a word', async () => {
    const { ui, row } = mount(THING.MAPS);
    fireEvent.click(row('Seal').getByRole('button', { name: 'Take back Seal' }));
    await waitFor(() => expect(ui.state.updateHandout).toHaveBeenCalledWith('h-2', expect.objectContaining({ visible_to_players: false })));
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
  });

  it('says nothing in the story when the change is refused', async () => {
    const { ui, row } = mount(THING.MAPS);
    expectConsoleError('[ErrorNotification] [state_write] Could not show this handout');
    expectConsoleError('[ErrorNotification] Original error: Error: no');
    ui.state.updateHandout.mockRejectedValue(new Error('no'));
    fireEvent.click(row('Letter').getByRole('button', { name: 'Show Letter' }));
    await waitFor(() => expect(ui.state.updateHandout).toHaveBeenCalled());
    await Promise.resolve();
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
  });
});

describe('dragging out of the folder', () => {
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
    const view = mount(THING.MAPS);
    const map = place('almanac-map');
    drag(view, 'Letter', map);
    expect(view.ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ visible_to_players: true }));
    drag(view, 'The drains', map);
    expect(view.ui.state.switchMap).toHaveBeenCalledWith('m-2');
  });

  it('shows a paper dropped on the open notebook but not on a closed one', () => {
    const view = mount(THING.MAPS);
    drag(view, 'Letter', place('notebook', { 'data-open': 'false' }));
    expect(view.ui.state.updateHandout).not.toHaveBeenCalled();
    drag(view, 'Letter', place('notebook', { 'data-open': 'true' }));
    expect(view.ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ visible_to_players: true }));
  });

  it('shows nothing when the paper is let go outside the folder but off every marked place', () => {
    const view = mount(THING.MAPS);
    drag(view, 'Letter', () => document.body);
    drag(view, 'The drains', () => document.body);
    expect(view.ui.state.updateHandout).not.toHaveBeenCalled();
    expect(view.ui.state.switchMap).not.toHaveBeenCalled();
  });

  it('does nothing when the paper is dropped back on the folder', () => {
    const view = mount(THING.MAPS);
    drag(view, 'Letter', (c) => c.querySelector('.open-thing'));
    expect(view.ui.state.updateHandout).not.toHaveBeenCalled();
  });

  it('leaves what everyone sees already where it is', () => {
    const { getByText } = mount(THING.MAPS);
    for (const name of ['Seal', 'The Old Cellar']) expect(getByText(name).closest('li').getAttribute('draggable')).toBeNull();
  });
});

describe('notes', () => {
  it('lists the notes of the GM, with plain text under each', () => {
    const { ui, paper } = mount(THING.NOTES);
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
