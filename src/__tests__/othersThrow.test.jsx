/** Everyone sees a public roll land. Quiet rolls send no dice, and nothing a sender types can break the table. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act } from '@testing-library/preact';
import { logInboundChat } from '../ui/inbound-chat.js';
import { resolveAttack } from '../ui/attack-modal.js';
import { postDiceRollToChat } from '../chat/announcements.js';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { DiceOverlay } from '../ui/table/DiceOverlay.jsx';
import { thrownDice } from '../ui/table/dice-faces.js';
import { lastThrowSignal, othersThrowSignal, rollVisibilitySignal, showThrow } from '../state/ui-signals.js';
import { VTT_ACTION_FIELD } from '../utils/constants.js';

const ME = '@me:hs';
const BO = '@bo:hs';
const GM = '@gm:hs';
const dice = { expression: '2d6+4', results: [5, 3], label: 'Sneak Attack' };
const rollBy = (extra = {}) => ({ v: 1, type: 'roll', action_id: 'a1', roll: { total: 12, dice }, ...extra });

function makeUi() {
  return /** @type {any} */ ({
    widgetManager: { userId: ME },
    state: {
      isGM: () => false, getCurrentCharacter: () => null, settings: {}, npcs: new Map(), characters: new Map(),
      powerLevels: { users: { [GM]: 100 } },
      tokens: new Map([
        ['bo', { id: 'bo', name: 'Boris', color: '#aa3322', owner_user_id: BO }],
        ['lurker', { id: 'lurker', name: 'Lurker', color: '#112233', visible: false }],
      ]),
      roomMembers: [{ userId: BO, displayname: 'Bo' }, { userId: GM, displayname: 'Gia' }],
    },
    _seenLogEventIds: new Set(), _findTokenForSender: () => null, _log: vi.fn(),
  });
}
const hear = (ui, extra = {}) => logInboundChat(ui, { sender: BO, body: 'Boris rolled', eventId: '$1', vttAction: rollBy({ actor_token_id: 'bo' }), ...extra });

beforeEach(() => { othersThrowSignal.value = null; lastThrowSignal.value = null; rollVisibilitySignal.value = 'public'; });
afterEach(() => { cleanup(); vi.useRealTimers(); rollVisibilitySignal.value = 'public'; });

describe('what a roll tells the room', () => {
  const chat = () => ({ state: { tokens: new Map() }, clientManager: { userId: ME }, _send: vi.fn(async () => true), _sendToGmRoom: vi.fn() });
  const roll = { expression: '2d6+4', results: [5, 3], modifiers: 4, total: 12, label: 'Sneak Attack' };

  it('carries the dice of a public roll, in a form the room accepts', async () => {
    const c = chat();
    await postDiceRollToChat(c, { ...roll, visibility: 'public' });
    const action = c._send.mock.calls[0][1][VTT_ACTION_FIELD];
    expect(action.roll).toEqual({ total: 12, dice });
    expect(parseVttAction(action)).toEqual(action);
  });

  it.each(['hidden', 'gm-room'])('carries no dice when the roll is %s', async (visibility) => {
    const c = chat();
    await postDiceRollToChat(c, { ...roll, visibility });
    const extra = (visibility === 'hidden' ? c._send : c._sendToGmRoom).mock.calls[0][1];
    expect(extra[VTT_ACTION_FIELD].roll).toEqual({ total: 12 });
  });

  it('leaves the dice out of a roll too big to send, and still sends its total', async () => {
    const c = chat();
    await postDiceRollToChat(c, { ...roll, expression: '200d6', results: Array(200).fill(1), total: 200 });
    expect(parseVttAction(c._send.mock.calls[0][1][VTT_ACTION_FIELD]).roll).toEqual({ total: 200 });
  });

  it.each([['public', true], ['hidden', false]])('an attack that is %s carries its dice: %s', async (visibility, carried) => {
    rollVisibilitySignal.value = visibility;
    const results = [{ rolls: [15], result: 22 }, { rolls: [4, 3], result: 11 }];
    const _send = vi.fn(async () => true);
    const ui = /** @type {any} */ ({
      state: { isGM: () => true, settings: {}, tokens: new Map([['a', { id: 'a', name: 'Aria' }], ['b', { id: 'b', name: 'Orc', ac: 10 }]]), characters: new Map(), npcs: new Map() },
      diceRoller: { roll: () => results.shift() }, chat: { _send },
    });
    await resolveAttack(ui, 'a', 'b', { name: 'Axe', attack_bonus: 7, damage: '2d6+4', damage_type: 'slashing' }, null);
    const { roll: sent } = parseVttAction(_send.mock.calls[0][1][VTT_ACTION_FIELD]);
    expect(sent).toEqual(carried ? {
      total: 22,
      dice: { expression: '1d20+7', results: [15], label: 'Axe' },
      damage: { expression: '2d6+4', results: [4, 3], total: 11, type: 'slashing' },
    } : { total: 22 });
  });
});

describe('what a client accepts', () => {
  it.each([
    ['a long expression', { ...dice, expression: 'd'.repeat(61) }],
    ['too many results', { ...dice, results: Array(101).fill(1) }],
    ['a fraction', { ...dice, results: [1.5] }],
    ['a long label', { ...dice, label: 'x'.repeat(121) }],
  ])('refuses %s', (_name, bad) => {
    expect(parseVttAction(rollBy({ roll: { total: 1, dice: bad } }))).toBeNull();
  });

  it('does not build the dice of a pool nobody could throw', () => {
    expect(thrownDice({ expression: '99999999999d6+1d4', results: [1, 2] }).dice).toHaveLength(2);
  });
});

describe('whose throw lands here', () => {
  it('names the thrower and brings their colour', () => {
    hear(makeUi());
    expect(othersThrowSignal.value.roll).toMatchObject({ ...dice, total: 12, who: 'Boris', color: '#aa3322' });
  });

  it('does not name a hidden token', () => {
    hear(makeUi(), { sender: GM, vttAction: rollBy({ actor_token_id: 'lurker' }) });
    expect(othersThrowSignal.value.roll).toMatchObject({ who: 'Gia', color: undefined });
  });

  it.each([
    ['my own', { sender: ME, vttAction: rollBy() }],
    ['an old one', { historical: true }],
    ['a late one', { stale: true }],
    ['a whisper', { whisperTo: ME }],
    ['one for the GMs', { vttVisibility: 'gm' }],
    ['one in the name of a token the sender does not own', { vttAction: rollBy({ actor_token_id: 'lurker' }) }],
    ['one without dice', { vttAction: rollBy({ roll: { total: 3 } }) }],
  ])('leaves out %s', (_name, extra) => {
    hear(makeUi(), extra);
    expect(othersThrowSignal.value).toBeNull();
  });

  it('leaves out one for the GMs on the GM side too', () => {
    const ui = makeUi();
    ui.state.isGM = () => true;
    hear(ui, { vttVisibility: 'gm' });
    expect(othersThrowSignal.value).toBeNull();
  });

  it('leaves out an event the log already holds', () => {
    const ui = makeUi();
    ui._seenLogEventIds.add('$1');
    hear(ui);
    expect(othersThrowSignal.value).toBeNull();
  });
});

describe('two people throw', () => {
  const faces = (c) => [...c.querySelectorAll('.throw-die')].map((d) => d.dataset.shows);
  const mine = { expression: '1d20', results: [17], total: 17, label: 'Stealth' };
  const after = (ms) => act(() => { vi.advanceTimersByTime(ms); });

  it('shows theirs with their name, and leaves the reading out to the story', () => {
    vi.useFakeTimers();
    const ui = makeUi();
    const { container } = render(h(DiceOverlay, { ui }));
    act(() => { hear(ui); });
    expect(faces(container)).toEqual(['5', '3']);
    const card = container.querySelector('.throw-card');
    expect(card.textContent).toContain('Boris: Sneak Attack');
    expect(card.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('.dice-overlay').getAttribute('style')).toContain('#aa3322');
    expect(lastThrowSignal.value).toBeNull();
    after(4000);
    expect(container.querySelector('.throw-card')).toBeNull();
  });

  it('never replaces mine, and does not come back when mine is gone', () => {
    vi.useFakeTimers();
    const ui = makeUi();
    const { container } = render(h(DiceOverlay, { ui }));
    act(() => { showThrow(mine); });
    after(1000);
    act(() => { hear(ui); });
    expect(faces(container)).toEqual(['17']);
    after(3100);
    expect(faces(container)).toEqual([]);
  });

  it('gives way to mine', () => {
    vi.useFakeTimers();
    const ui = makeUi();
    const { container } = render(h(DiceOverlay, { ui }));
    act(() => { hear(ui); });
    act(() => { showThrow(mine); });
    expect(faces(container)).toEqual(['17']);
    after(4100);
    expect(faces(container)).toEqual([]);
  });
});
