/** Day one in the Table look: the GM's first paper, and the cards a player without a character picks from. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { render, cleanup, fireEvent, waitFor, act } from '@testing-library/preact';
import { getGameSystemPresets } from '../state/rulesets.js';
import ready from '../content/ready-characters.json';
import { LOG_KINDS } from '../utils/constants.js';

vi.mock('../ui/InvitePlayerModal.jsx', () => ({ showInvitePlayerModal: vi.fn() }));
vi.mock('../ui/chat-send.js', () => ({ sendPlainChatMessage: vi.fn(async () => true) }));

const { Seat } = await import('../ui/table/Seat.jsx');
const { dayOneStep } = await import('../ui/table/day-one.js');
const { showInvitePlayerModal } = await import('../ui/InvitePlayerModal.jsx');
const { sendPlainChatMessage } = await import('../ui/chat-send.js');
const { charactersSignal, roomMembersSignal } = await import('../state/signals.js');
const { bumpLogVersion } = await import('../state/ui-signals.js');

const PRESETS = getGameSystemPresets();

/** The shell keeps whether the player is watching, so the place needs a keeper here. */
function Place({ ui, phone = false }) {
  const [watching, setWatching] = useState(false);
  return h(Seat, { ui, phone, watching, onWatching: setWatching });
}
const ME = '@me:m';

/** @param {{ isGM?: boolean, system?: string, characters?: any[], members?: number, log?: any[], map?: any, campaign?: boolean, phone?: boolean }} [opts] */
function mount({ isGM = false, system = 'dnd5e', characters = [], members = 1, log = [], map = null, campaign = true, phone = false } = {}) {
  const roomMembers = Array.from({ length: members }, (_, i) => ({ userId: `@p${i}:m` }));
  roomMembersSignal.value = roomMembers;
  const byId = new Map(characters.map((c) => [c.id, c]));
  charactersSignal.value = byId;
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => isGM, map, roomMembers, tokens: new Map(), characters: byId, npcs: new Map(), items: new Map(), spells: new Map(),
      maps: new Map(), handouts: new Map(), pages: new Map(), fog: {}, selectedToken: null, getCurrentCharacter: () => null,
      canEditEntity: (c) => isGM || c.player_user_id === ME, widgetManager: { userId: ME }, powerLevels: {},
      settings: { system, systemConfig: PRESETS[system] }, yjs: { settingsMap: new Map(campaign ? [['', {}]] : []) },
      updateCharacter: vi.fn(async (id, c) => { byId.set(id, c); charactersSignal.value = new Map(byId); }),
    },
    widgetManager: { userId: ME }, activityLog: log, _isMyCombatTurn: () => false, _toast: vi.fn(),
    switchTab: vi.fn(), showCharacterWizard: vi.fn(), claimCharacter: vi.fn(),
  });
  return { ui, ...render(h(Place, { ui, phone })) };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  charactersSignal.value = new Map();
  roomMembersSignal.value = [];
});

describe('dayOneStep', () => {
  it('asks for an opening, then players, then nothing', () => {
    expect(dayOneStep({ wrote: false, memberCount: 1 })).toBe('begin');
    expect(dayOneStep({ wrote: true, memberCount: 1 })).toBe('invite');
    expect(dayOneStep({ wrote: true, memberCount: 2 })).toBeNull();
    expect(dayOneStep({ wrote: false, memberCount: 3 })).toBeNull();
  });
});

describe('the GM’s first paper', () => {
  it('begins in the book and sends the sample opening', () => {
    const { getByRole } = mount({ isGM: true });
    expect(getByRole('heading', { name: 'Begin in the book' })).toBeTruthy();
    fireEvent.click(getByRole('button', { name: 'Use a sample opening' }));
    expect(vi.mocked(sendPlainChatMessage).mock.calls[0][1]).toMatch(/^The steps end at a low stone room/);
  });

  it('moves on to inviting once the GM has written', () => {
    const { ui, getByRole } = mount({ isGM: true });
    act(() => {
      ui.activityLog.push({ kind: LOG_KINDS.CHAT, sender: ME });
      bumpLogVersion();
    });
    fireEvent.click(getByRole('button', { name: 'Invite players' }));
    expect(showInvitePlayerModal).toHaveBeenCalledWith(ui);
  });

  it('says what to do next with and without a map', () => {
    expect(mount({ isGM: true, members: 3 }).getByText(/When you need a map, put one down/)).toBeTruthy();
    cleanup();
    expect(mount({ isGM: true, members: 3, map: { id: 'm' } }).getByText(/Select a token/)).toBeTruthy();
  });
});

describe('a player without a character', () => {
  const [first, second] = ready.dnd5e;

  it('gets a sheet and a hand from a ready-made card', async () => {
    const { ui, findByRole, getByRole, queryByRole } = mount();
    fireEvent.click(await findByRole('button', { name: new RegExp(`^${first.name}`) }));
    await waitFor(() => expect(getByRole('region', { name: `Sheet of ${first.name}` })).toBeTruthy());
    const [id, saved] = ui.state.updateCharacter.mock.calls[0];
    expect(saved).toMatchObject({ id, name: first.name, player_user_id: ME, hp_current: first.fields.hp_max });
    expect(getByRole('button', { name: new RegExp(`^${first.fields.actions[0].name}`) })).toBeTruthy();
    expect(queryByRole('heading', { name: 'Who are you?' })).toBeNull();
  });

  it('moves focus to the new sheet, since the card that was pressed is gone', async () => {
    const { findByRole, getByRole } = mount();
    const pressed = await findByRole('button', { name: new RegExp(`^${first.name}`) });
    pressed.focus();
    fireEvent.click(pressed);
    await waitFor(() => expect(getByRole('region', { name: `Sheet of ${first.name}` })).toBeTruthy());
    expect(document.activeElement).toBe(getByRole('heading', { name: first.name }));
  });

  it('moves focus to the first card of the hand on a phone, where the sheet is hidden', async () => {
    const { findByRole, getByRole } = mount({ phone: true });
    const pressed = await findByRole('button', { name: new RegExp(`^${first.name}`) });
    pressed.focus();
    fireEvent.click(pressed);
    await waitFor(() => expect(getByRole('group', { name: `${first.name}, at a glance` })).toBeTruthy());
    expect(document.activeElement?.classList.contains('hand-card')).toBe(true);
  });

  it('is not offered one that somebody took', async () => {
    const { findByRole, queryByRole } = mount({ characters: [{ id: 'c', type: 'pc', name: first.name, player_user_id: '@other:m' }] });
    await findByRole('button', { name: new RegExp(`^${second.name}`) });
    expect(queryByRole('button', { name: new RegExp(`^${first.name}`) })).toBeNull();
  });

  it('can claim one the GM prepared', () => {
    const { ui, getByRole } = mount({ characters: [{ id: 'c-9', type: 'pc', name: 'Hob', class_level: 'Miller' }] });
    fireEvent.click(getByRole('button', { name: /^Hob/ }));
    expect(ui.claimCharacter).toHaveBeenCalledWith('c-9');
  });

  it('can make one, or just watch and come back', () => {
    const { ui, getByRole, queryByRole } = mount();
    fireEvent.click(getByRole('button', { name: /^Make your own/ }));
    expect(ui.showCharacterWizard).toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: /^Just watch/ }));
    expect(queryByRole('heading', { name: 'Who are you?' })).toBeNull();
    // A phone hides every other sheet card in the Table pane, and keeps this one.
    expect(getByRole('region', { name: 'Sheet' }).classList.contains('sheet-card--empty')).toBe(true);
    fireEvent.click(getByRole('button', { name: 'Choose a character' }));
    expect(getByRole('heading', { name: 'Who are you?' })).toBeTruthy();
  });

  it('is offered nothing in a plain chat room, where a card would write campaign data', () => {
    const { queryByRole } = mount({ campaign: false });
    expect(queryByRole('heading', { name: 'Who are you?' })).toBeNull();
    expect(queryByRole('button', { name: 'Choose a character' })).toBeNull();
  });
});
