/** A handout for one player: who may read it, how it is given, and the letter that player finds. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, waitFor, within, act } from '@testing-library/preact';
import { canReadHandout, handoutPlayers, readersFields, readersText, readersValue } from '../ui/handout-readers.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { loadMoreHistory } from '../ui/log-panel.js';
import { resolveWikiTokens } from '../ui/wikilink-refs.js';
import { showHandoutForm, toggleHandoutVisibility } from '../ui/handouts-panel.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { FloatingDocs, openDoc, closeAllDocs } from '../ui/FloatingDoc.jsx';
import { JournalDrawer } from '../ui/index-sections.js';
import { Letters } from '../ui/table/Letters.jsx';
import { ShowPaper } from '../ui/table/ShowPaper.jsx';
import { TurnCards } from '../ui/table/TurnCards.jsx';
import { OpenedThing } from '../ui/table/OpenThing.jsx';
import { THING } from '../ui/table/things.js';
import { charactersSignal, handoutsSignal, initiativeSignal, roomMembersSignal, tokensSignal } from '../state/signals.js';

// dnd-kit is stubbed, as in the other initiative tests.
vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => h('div', null, props.children), horizontalListSortingStrategy: vi.fn(), verticalListSortingStrategy: vi.fn(),
}));

const GM = '@gm:m';
const MARA = '@mara:m';
const PIP = '@pip:m';
const LETTER = { id: 'h-1', title: 'Sealed letter', content: 'Come to the mill.', given_to: MARA };

function makeUi({ me = GM, handout = LETTER } = {}) {
  const isGM = me === GM;
  roomMembersSignal.value = [
    { userId: GM, displayname: 'Cody' }, { userId: MARA, displayname: 'Mara' }, { userId: PIP, displayname: 'Pip' },
  ];
  charactersSignal.value = new Map([
    ['c-1', { id: 'c-1', name: 'Aria', player_user_id: MARA }],
    ['c-2', { id: 'c-2', name: 'Spare' }],
  ]);
  tokensSignal.value = new Map([
    ['t-1', { id: 't-1', name: 'Aria', owner_user_id: MARA }], ['t-2', { id: 't-2', name: 'Orc', owner_user_id: GM }],
  ]);
  handoutsSignal.value = new Map([[handout.id, handout]]);
  const empty = () => new Map();
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM, userId: me, widgetManager: { userId: me }, powerLevels: { users: { [GM]: 100 } },
      roomMembers: roomMembersSignal.value, characters: charactersSignal.value, tokens: tokensSignal.value,
      handouts: handoutsSignal.value, pages: empty(), tables: empty(), npcs: empty(), items: empty(), spells: empty(), maps: empty(),
      settings: {}, fog: {}, initiative: initiativeSignal.value, refreshing: false,
      updateHandout: vi.fn(async () => {}),
    },
    widgetManager: { userId: me, roomId: '!r:m' }, chat: { announceMessage: vi.fn(async () => true) },
    _log: vi.fn(), _toast: vi.fn(), openDoc, closeDoc: vi.fn(), bringDocToFront: vi.fn(), openMapsPanel: vi.fn(), showHandoutForm: vi.fn(),
    _isMyCombatTurn: () => false, rollInitiative: vi.fn(), showPageForm: vi.fn(),
  });
}

afterEach(() => {
  closeAllOpenModals(); closeAllDocs(); cleanup(); localStorage.clear();
  handoutsSignal.value = new Map(); charactersSignal.value = new Map(); tokensSignal.value = new Map(); roomMembersSignal.value = [];
  initiativeSignal.value = { active: false, order: [] };
});

describe('who can read a handout', () => {
  it('is the GM and the one player it was given to', () => {
    expect([GM, MARA, PIP].map((me) => canReadHandout(makeUi({ me }).state, LETTER))).toEqual([true, true, false]);
    expect(canReadHandout(makeUi({ me: PIP }).state, { visible_to_players: true })).toBe(true);
    expect(canReadHandout(makeUi({ me: PIP }).state, {})).toBe(false);
  });

  it('is written as a choice, and one choice clears the other', () => {
    for (const value of ['', 'everyone', MARA]) expect(readersValue(readersFields(value))).toBe(value);
    expect(readersFields('everyone')).toEqual({ visible_to_players: true, given_to: null });
    expect(readersFields(MARA)).toEqual({ visible_to_players: false, given_to: MARA });
    expect(readersText(makeUi(), LETTER)).toBe('Only Mara can read it');
  });

  it('offers the players with their characters, and no GM', () => {
    expect(handoutPlayers(makeUi())).toEqual([
      { userId: MARA, name: 'Mara', character: 'Aria' }, { userId: PIP, name: 'Pip', character: '' },
    ]);
  });

  it('keeps it out of the journal and the open papers of other players', () => {
    const other = makeUi({ me: PIP });
    openDoc('handout', 'h-1');
    const view = render(h('div', null, [h(JournalDrawer, { ui: other }), h(FloatingDocs, { ui: other })]));
    expect(view.container.textContent).not.toContain('Sealed letter');
    expect(view.container.textContent).not.toContain('Come to the mill');
  });

  it('opens for its player with the privacy sentence', () => {
    openDoc('handout', 'h-1');
    const { getByRole } = render(h(FloatingDocs, { ui: makeUi({ me: MARA }) }));
    expect(getByRole('dialog', { name: 'Sealed letter' }).textContent)
      .toContain('Only you and the GM see this here. Anyone in this room can still read it in another Matrix app.');
  });
});

describe('giving', () => {
  const hidden = { ...LETTER, given_to: null };

  it('goes to the player picked under Give, with no word to the room', async () => {
    const ui = makeUi({ handout: hidden });
    const { getByRole } = render(h(ShowPaper, { ui, dragProps: () => ({}) }));
    fireEvent.click(getByRole('button', { name: 'Give Sealed letter' }));
    const dialog = within(await waitFor(() => document.querySelector('#give-handout-modal') ?? Promise.reject(new Error('closed'))));
    fireEvent.click(dialog.getByRole('button', { name: /Mara/ }));
    await waitFor(() => expect(ui._log).toHaveBeenCalledWith(expect.any(String), 'You give <b>Sealed letter</b> to Mara.'));
    expect(ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ given_to: MARA, visible_to_players: false }));
    expect(ui.chat.announceMessage).not.toHaveBeenCalled();
    expect(document.querySelector('#give-handout-modal')).toBeNull();
  });

  it('is taken back from its row', async () => {
    const ui = makeUi();
    const { getByRole, getByText } = render(h(ShowPaper, { ui, dragProps: () => ({}) }));
    expect(getByText('Only Mara can read it')).toBeTruthy();
    fireEvent.click(getByRole('button', { name: 'Take back Sealed letter' }));
    await waitFor(() => expect(ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ given_to: null })));
  });

  const dropOn = (view, target) => {
    const row = view.getByText('Sealed letter').closest('li');
    fireEvent.dragStart(row, { dataTransfer: { setData: vi.fn() } });
    target.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    fireEvent.dragEnd(row, { dataTransfer: {} });
  };
  const table = (ui) => render(h('div', null, [h(TurnCards, { ui }), h(OpenedThing, { ui, thing: THING.MAPS, onClose: () => {} })]));

  it('goes to the player whose name card it is dropped on', () => {
    const ui = makeUi({ handout: hidden });
    const view = table(ui);
    dropOn(view, view.getByText('Aria'));
    expect(ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ given_to: MARA, visible_to_players: false }));
  });

  it('ends the drag on the drop, since a given row no longer hears dragend', async () => {
    const view = table(makeUi({ handout: hidden }));
    const screen = view.container.querySelector('.open-thing');
    fireEvent.dragStart(view.getByText('Sealed letter').closest('li'), { dataTransfer: { setData: vi.fn() } });
    expect(screen.getAttribute('data-dragging')).toBe('give');
    view.getByText('Aria').dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await waitFor(() => expect(screen.hasAttribute('data-dragging')).toBe(false));
  });

  it('works on the turn order, and a card without a player shows it to nobody', () => {
    initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [{ token_id: 't-1', name: 'Aria' }, { token_id: 't-2', name: 'Orc' }] };
    const ui = makeUi({ handout: hidden });
    const view = table(ui);
    dropOn(view, view.getByText('Orc'));
    expect(ui.state.updateHandout).not.toHaveBeenCalled();
    dropOn(view, view.getByText('Aria'));
    expect(ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ given_to: MARA }));
  });

  it('can be chosen in the form', () => {
    showHandoutForm(makeUi(), 'h-1');
    const select = /** @type {HTMLSelectElement} */ (document.getElementById('handout-readers'));
    expect(select.value).toBe(MARA);
    expect([...select.options].map((o) => o.textContent)).toEqual(['Only you, for now', 'Everyone', 'Mara (Aria)', 'Pip']);
  });

  it('ends when the GM shows the handout to everyone', async () => {
    const ui = makeUi();
    await toggleHandoutVisibility(ui, 'h-1');
    expect(ui.state.updateHandout).toHaveBeenCalledWith('h-1', expect.objectContaining({ visible_to_players: true, given_to: null }));
  });
});

describe('the letter', () => {
  const letters = (me) => {
    const ui = makeUi({ me });
    return render(h('div', null, [h(Letters, { ui }), h(FloatingDocs, { ui })]));
  };

  it('waits for its player until it has been opened', async () => {
    const { getByRole, queryByRole, unmount } = letters(MARA);
    fireEvent.click(getByRole('button', { name: /Sealed letter/ }));
    await waitFor(() => expect(getByRole('dialog', { name: 'Sealed letter' })).toBeTruthy());
    await waitFor(() => expect(queryByRole('button', { name: /Sealed letter/ })).toBeNull());
    unmount(); closeAllDocs();
    expect(letters(MARA).queryByRole('button', { name: /Sealed letter/ })).toBeNull();
  });

  it('folds again when it is taken back and given again', async () => {
    const { getByRole, queryByRole } = letters(MARA);
    fireEvent.click(getByRole('button', { name: /Sealed letter/ }));
    await waitFor(() => expect(queryByRole('button', { name: /Sealed letter/ })).toBeNull());
    act(() => { closeAllDocs(); handoutsSignal.value = new Map([['h-1', { ...LETTER, given_to: null }]]); });
    act(() => { handoutsSignal.value = new Map([['h-1', LETTER]]); });
    await waitFor(() => expect(getByRole('button', { name: /Sealed letter/ })).toBeTruthy());
  });

  it('stays open across a reload that has not loaded the handouts yet', async () => {
    const { getByRole, queryByRole } = letters(MARA);
    fireEvent.click(getByRole('button', { name: /Sealed letter/ }));
    await waitFor(() => expect(queryByRole('button', { name: /Sealed letter/ })).toBeNull());
    act(() => { closeAllDocs(); handoutsSignal.value = new Map(); });
    act(() => { handoutsSignal.value = new Map([['h-1', LETTER]]); });
    expect(queryByRole('button', { name: /Sealed letter/ })).toBeNull();
  });

  it('lies on no other table', () => {
    expect(letters(PIP).queryByRole('button', { name: /Sealed letter/ })).toBeNull();
    cleanup();
    expect(letters(GM).queryByRole('button', { name: /Sealed letter/ })).toBeNull();
  });
});

describe('a link to a handout in the story', () => {
  const SHOWN = { ...LETTER, given_to: null, visible_to_players: true };
  const LINK = 'a.wikilink[data-handout-id="h-1"]';
  const SAYS = 'The GM shows [[Sealed letter]].';

  const liveLine = (me, handout) => {
    const ui = makeUi({ me, handout });
    ui._findTokenForSender = () => null;
    logInboundChat(ui, { sender: GM, body: SAYS, historical: false });
    return ui._log.mock.calls[0][1];
  };

  const oldLine = async (me, handout) => {
    const ui = makeUi({ me, handout });
    ui.activityLog = []; ui._seenLogEventIds = new Set();
    const chunk = [{ type: 'm.room.message', event_id: '$1', sender: GM, content: { msgtype: 'm.text', body: SAYS } }];
    ui.widgetManager.getApi = () => ({ getMessages: async () => ({ chunk }), hasMoreHistory: true });
    await loadMoreHistory(ui);
    return ui.activityLog[0].html;
  };

  it('opens in a live chat line, for a player who may read it', () => {
    expect(liveLine(PIP, SHOWN)).toContain('data-handout-id="h-1"');
  });

  it('opens in a line loaded from history', async () => {
    expect(await oldLine(PIP, SHOWN)).toContain('data-handout-id="h-1"');
  });

  it('opens from a log row that resolves its links late', () => {
    expect(resolveWikiTokens('[[Sealed letter]]', makeUi({ me: PIP, handout: SHOWN }))).toContain('data-handout-id="h-1"');
  });

  it('is plain text for a player who may not read it', async () => {
    for (const html of [liveLine(PIP, LETTER), await oldLine(PIP, LETTER)]) {
      expect(html).toContain('Sealed letter');
      expect(html).not.toContain('data-handout-id');
    }
    expect(resolveWikiTokens('[[Sealed letter]]', makeUi({ me: PIP }))).not.toContain('data-handout-id');
  });

  it('opens for its one player and for the GM', () => {
    expect(liveLine(MARA, LETTER)).toContain('data-handout-id="h-1"');
    expect(liveLine(GM, LETTER)).toContain('data-handout-id="h-1"');
  });

  it('is plain text in another handout for a player who may not read it', () => {
    const ui = makeUi({ me: PIP });
    ui.state.handouts.set('h-2', { id: 'h-2', title: 'Notice', content: 'See [[Sealed letter]].', visible_to_players: true });
    openDoc('handout', 'h-2');
    const { container } = render(h(FloatingDocs, { ui }));
    expect(container.textContent).toContain('See Sealed letter.');
    expect(container.querySelector(LINK)).toBeNull();
  });

  it('is a link in another handout for the GM', () => {
    const ui = makeUi({ me: GM });
    ui.state.handouts.set('h-2', { id: 'h-2', title: 'Notice', content: 'See [[Sealed letter]].', visible_to_players: true });
    openDoc('handout', 'h-2');
    expect(render(h(FloatingDocs, { ui })).container.querySelector(LINK)).toBeTruthy();
  });
});

describe('the picture in a handout', () => {
  const show = (image_url) => {
    const ui = makeUi({ me: PIP, handout: { id: 'h-1', title: 'Map scrap', content: '', visible_to_players: true, image_url } });
    openDoc('handout', 'h-1');
    return render(h(FloatingDocs, { ui })).container;
  };

  it('loads an mxc address through the media path', () => {
    expect(show('mxc://hs.example/abc123').querySelector('img.floating-doc__image').getAttribute('src'))
      .toContain('/_matrix/media/v3/download/hs.example/abc123');
  });

  it('says so when it fails to load', () => {
    const container = show('https://x/scrap.png');
    fireEvent.error(container.querySelector('img.floating-doc__image'));
    expect(container.querySelector('img.floating-doc__image')).toBeNull();
    expect(container.textContent).toContain('This image failed to load.');
  });
});
