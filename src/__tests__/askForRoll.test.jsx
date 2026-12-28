/**
 * The GM asks a character for a roll. The player answers with one press, and
 * the story says how it went. What is still open is read from the story.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { answerRequest, checksOf, openRequestFor } from '../ui/ask/requests.js';
import { RequestCard } from '../ui/ask/RequestCard.jsx';
import { AskForm } from '../ui/ask/AskForRoll.jsx';
import { ExtraRolls } from '../ui/composer/dice-controls.jsx';
import { rollAttributeCheck, rollSkillCheck } from '../ui/dice-helpers.js';
import { rerollCheck } from '../ui/narrative/reroll.js';
import { handleDiceRollResult } from '../ui/state-updater.js';
import { log, loadMoreHistory } from '../ui/log-panel.js';
import { logInboundChat } from '../ui/inbound-chat.js';
import { buildLogItems } from '../ui/log-grouping.js';
import { postDiceRollToChat } from '../chat/announcements.js';
import { trustVttAction } from '../chat/vtt-action-trust.js';
import { buildVttAction } from '../chat/vtt-action.js';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { othersThrowSignal, rollVisibilitySignal } from '../state/ui-signals.js';
import { ACTION_TYPES, EVENT_TYPES, VTT_ACTION_FIELD, VTT_EVENTS } from '../utils/constants.js';

const GM = '@gm:hs';
const PLAYER = '@pat:hs';
const OTHER = '@sam:hs';
const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));

const request = (extra = {}) => buildVttAction(ACTION_TYPES.REQUEST, {
  action_id: 'ask-1', character_ids: ['mara'], check: 'skills:stealth', target: 13, stake: 'the guard wakes', ...extra,
});
const answer = (request_id, character_id) => ({ action: { type: ACTION_TYPES.ROLL, request_id, character_id } });

let onRoll;

/** @param {{ me?: string, system?: string, rolls?: Array<[number, number[]]> }} [options] */
function makeUi({ me = PLAYER, system = 'dnd5e', rolls = [] } = {}) {
  const state = {
    powerLevels: { users: { [GM]: 100 }, users_default: 0 },
    isGM: () => me === GM,
    settings: { systemConfig: ruleset(system) },
    selectedToken: 'orc',
    tokens: new Map([['orc', { id: 'orc', name: 'Orc' }]]),
    characters: new Map([
      ['mara', { id: 'mara', name: 'Mara', type: 'pc', claimed_by_user_id: PLAYER, attributes: { dex: 14, dx: 12, cool: 1, careful: 2 } }],
      ['tom', { id: 'tom', name: 'Tom', type: 'pc', claimed_by_user_id: OTHER, attributes: {} }],
      ['stray', { id: 'stray', name: 'Stray', type: 'pc', attributes: {} }],
    ]),
    npcs: new Map(), items: new Map(), spells: new Map(), roomMembers: [],
    getCurrentCharacter: () => null,
  };
  const ui = /** @type {any} */ ({
    state, widgetManager: { userId: me }, activityLog: [], _seenLogEventIds: new Set(),
    _toast: vi.fn(), updateDiceResult: vi.fn(), _calcModifier: () => 2, _findTokenForSender: () => null,
    patchEntity: vi.fn(async () => {}),
    diceRoller: { roll: (formula) => { const [result, dice] = rolls.shift(); return { formula, rolls: dice, modifier: result - dice.reduce((a, b) => a + b, 0), result }; } },
  });
  ui._log = (...args) => log(ui, ...args);
  ui.rollAttributeCheck = (...args) => rollAttributeCheck(ui, ...args);
  ui.rollSkillCheck = (...args) => rollSkillCheck(ui, ...args);
  ui.chat = { state, clientManager: { userId: me }, announcements: {}, _send: vi.fn(async () => true), postDiceRollToChat: (r) => postDiceRollToChat(ui.chat, r) };
  onRoll = (e) => { ui.last = e.detail; handleDiceRollResult(ui, e); };
  window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
  return ui;
}

const ask = (ui, action = request()) => { ui._log('chat', 'asked', { eventId: `$${action.action_id}`, sender: GM, action }); return action; };
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const sent = (ui) => { const [body, extra] = ui.chat._send.mock.calls.at(-1); return { body, extra, action: extra[VTT_ACTION_FIELD] }; };

afterEach(() => {
  cleanup();
  rollVisibilitySignal.value = 'public';
  window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
});

describe('an open request', () => {
  const first = { action: request() };

  it('stays open until that character has answered', () => {
    expect(openRequestFor([first], 'mara')).toBe(first.action);
    expect(openRequestFor([first], 'tom')).toBeNull();
    expect(openRequestFor([answer('other', 'mara'), first], 'mara')).toBe(first.action);
    expect(openRequestFor([answer('ask-1', 'mara'), first], 'mara')).toBeNull();
  });

  it('gives way to a newer one, for the characters the newer one names', () => {
    const party = { action: request({ character_ids: ['mara', 'tom'] }) };
    const next = { action: request({ action_id: 'ask-2' }) };
    expect(openRequestFor([next, party], 'mara')).toBe(next.action);
    expect(openRequestFor([next, party], 'tom')).toBe(party.action);
    expect(openRequestFor([answer('ask-2', 'mara'), next, party], 'mara')).toBeNull();
  });
});

describe('who may ask and answer', () => {
  const { state } = makeUi();
  const reply = buildVttAction(ACTION_TYPES.ROLL, { request_id: 'ask-1', character_id: 'mara', roll: { total: 15 } });

  it('is the GM, and the owner of the character', () => {
    expect(trustVttAction(state, GM, request())).toEqual(request());
    expect(trustVttAction(state, PLAYER, request())).toBeNull();
    expect(trustVttAction(state, PLAYER, reply)).toEqual(reply);
    expect(trustVttAction(state, OTHER, reply)).toBeNull();
    expect(trustVttAction(state, GM, reply)).toEqual(reply);
  });

  it('keeps the fields through validation, within their limits', () => {
    expect(parseVttAction(request())).toEqual(request());
    expect(parseVttAction(reply)).toEqual(reply);
    expect(parseVttAction(request({ stake: 'x'.repeat(201) }))).toBeNull();
    expect(parseVttAction(request({ character_ids: Array(51).fill('c') }))).toBeNull();
  });
});

describe('the card', () => {
  it('shows the check and the stake, and one press answers it', () => {
    const ui = makeUi({ rolls: [[15, [13]]] });
    const action = ask(ui);
    render(h(RequestCard, { ui, request: action }));
    expect(document.body.textContent).toContain('Roll Stealth, target 13');
    expect(document.body.textContent).toContain('At stake: the guard wakes.');
    press('Roll Stealth');
    expect(sent(ui).body).toBe('Mara, Stealth check **15**, success (1d20+2: 13)');
    expect(sent(ui).action).toMatchObject({ type: ACTION_TYPES.ROLL, request_id: 'ask-1', character_id: 'mara' });
    // The orc is selected on the map. It did not make this roll.
    expect(sent(ui).action.actor_token_id).toBeUndefined();
    expect(openRequestFor(ui.activityLog, 'mara')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has no button for anyone else, and names who has yet to roll', () => {
    const ui = makeUi({ me: GM });
    const action = ask(ui, request({ character_ids: ['mara', 'tom'] }));
    ui.activityLog.unshift(answer('ask-1', 'tom'));
    render(h(RequestCard, { ui, request: action }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.body.textContent).toContain('Waiting for Mara.');
  });

  it('keeps the row of the roller a dice row', () => {
    const ui = makeUi({ rolls: [[15, [13]]] });
    render(h(RequestCard, { ui, request: ask(ui) }));
    press('Roll Stealth');
    expect(buildLogItems(ui.activityLog, 'dice', '').items.map((i) => i.kind)).toEqual(['synth', 'action']);
  });

  it('says so when the character has no such check', () => {
    const ui = makeUi();
    render(h(RequestCard, { ui, request: ask(ui, request({ check: 'skills:nope' })) }));
    press('Roll');
    expect(ui._toast).toHaveBeenCalled();
    expect(ui.chat._send).not.toHaveBeenCalled();
  });
});

describe('a saving throw', () => {
  it('rolls the save of the ruleset with the number on the sheet, or the modifier', () => {
    const ui = makeUi({ rolls: [[17, [12]], [14, [12]]] });
    ui.state.characters.get('mara').saving_throws = { con: 5 };
    answerRequest(ui, request({ check: 'saves:con', target: 10 }), ui.state.characters.get('mara'));
    expect(sent(ui).body).toBe('Mara, Constitution save **17**, success (1d20+5: 12)');
    answerRequest(ui, request({ check: 'saves:dex', target: 10 }), ui.state.characters.get('mara'));
    expect(sent(ui).body).toBe('Mara, Dexterity save **14**, success (1d20+2: 12)');
  });

  it('is offered only where the ruleset ties saves to an attribute', () => {
    const saves = (system) => checksOf(makeUi({ system }).state, { attributes: {} }, 'saves');
    expect(saves('dnd5e')).toHaveLength(6);
    expect(saves('ose')).toEqual([]);
    expect(saves('fate')).toEqual([]);
  });
});

describe('how it went', () => {
  const play = (options, extra) => {
    const ui = makeUi(options);
    render(h(RequestCard, { ui, request: ask(ui, request(extra)) }));
    press(/^Roll/);
    return ui;
  };

  it('repeats the stake after a failure', () => {
    const ui = play({ rolls: [[9, [7]]] });
    expect(sent(ui).body).toBe('Mara, Stealth check **9**, failure (1d20+2: 7). At stake: the guard wakes.');
    expect(ui.activityLog[0].text).toContain('At stake: the guard wakes.');
  });

  it('says nothing without a target', () => {
    const ui = play({ rolls: [[9, [7]]] }, { target: undefined });
    expect(sent(ui).body).toBe('Mara, Stealth check **9** (1d20+2: 7)');
  });

  it('is judged by the bands of the ruleset', () => {
    const miss = play({ system: 'pbta', rolls: [[5, [2, 3]]] }, { check: 'attributes:cool', target: undefined });
    expect(sent(miss).body).toMatch(/\*\*5\*\*, miss .*At stake: the guard wakes\.$/);
    cleanup();
    window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
    const partial = play({ system: 'pbta', rolls: [[8, [4, 4]]] }, { check: 'attributes:cool', target: undefined });
    expect(sent(partial).body).toContain(', partial hit');
    expect(sent(partial).body).not.toContain('At stake');
  });

  it.each([[12, 'success'], [13, 'failure']])('rolls under the number on the sheet: %i is a %s', (total, word) => {
    const ui = play({ system: 'gurps', rolls: [[total, [total]]] }, { check: 'attributes:dx', target: undefined });
    expect(sent(ui).body).toContain(`, ${word}`);
  });

  it('meets a target exactly with Fate dice', () => {
    const ui = play({ system: 'fate', rolls: [[2, [0, 0, 0, 0]]] }, { check: 'attributes:careful', target: 2 });
    expect(sent(ui).body).toContain(', success');
  });

  it('stays unsaid in a secret roll, and a roll for oneself goes to the GM', () => {
    rollVisibilitySignal.value = 'self';
    const ui = play({ rolls: [[9, [7]]] });
    expect(sent(ui).body).toBe('Mara, Stealth check **9** (1d20+2: 7)');
    expect(sent(ui).extra.vtt_visibility).toBe('gm');
    expect(sent(ui).action.request_id).toBe('ask-1');
  });

  it('is judged again after a reroll', async () => {
    const ui = play({ rolls: [[9, [7]], [16, [14]]] });
    await rerollCheck(ui, ui.state.characters.get('mara'), { field: 'bennies', reroll: { note: 'Benny' } }, ui.last);
    expect(sent(ui).body).toContain('success');
    expect(sent(ui).action.request_id).toBe('ask-1');
  });
});

describe('the story of another person', () => {
  const event = (sender, action, id) => ({
    type: EVENT_TYPES.ROOM_MESSAGE, sender, event_id: id, origin_server_ts: 1, content: { msgtype: 'm.text', body: 'text', [VTT_ACTION_FIELD]: action },
  });

  it('knows an open request live and after a reload', async () => {
    const live = makeUi({ me: OTHER });
    logInboundChat(live, { sender: GM, body: 'text', eventId: '$1', vttAction: request() });
    expect(openRequestFor(live.activityLog, 'mara')).toMatchObject({ action_id: 'ask-1' });

    const reloaded = makeUi({ me: PLAYER });
    const reply = buildVttAction(ACTION_TYPES.ROLL, { request_id: 'ask-1', character_id: 'mara', roll: { total: 15 } });
    const later = request({ action_id: 'ask-2', character_ids: ['tom'] });
    const chunk = [event(GM, request(), '$1'), event(PLAYER, reply, '$2'), event(GM, later, '$3')];
    reloaded.widgetManager.getApi = () => ({ getMessages: async () => ({ chunk }) });
    await loadMoreHistory(reloaded);
    expect(openRequestFor(reloaded.activityLog, 'mara')).toBeNull();
    expect(openRequestFor(reloaded.activityLog, 'tom')).toMatchObject({ action_id: 'ask-2' });
  });
});

describe('the dice of an answer', () => {
  it('land under the name of the character', () => {
    const ui = makeUi({ me: GM });
    logInboundChat(ui, { sender: PLAYER, body: 'text', eventId: '$1', vttAction: buildVttAction(ACTION_TYPES.ROLL, {
      request_id: 'ask-1', character_id: 'mara', roll: { total: 15, dice: { expression: '1d20', results: [15] } },
    }) });
    expect(othersThrowSignal.value.roll.who).toBe('Mara');
  });
});

describe('asking', () => {
  const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const form = (options, characterId) => {
    const ui = makeUi({ me: GM, ...options });
    const close = vi.fn();
    render(h(AskForm, { ui, characterId, close }));
    return { ui, close };
  };
  let ui; let close;
  beforeEach(() => { ({ ui, close } = form()); });

  it('sends one sentence that any chat app can show, and the request with it', async () => {
    fill('Who rolls', 'mara');
    fill('Check', 'skills:stealth');
    fill('Target number', '13');
    fill('What is at stake', 'The guard wakes.');
    press('Ask');
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(sent(ui).body).toBe('Mara, roll Stealth, target 13. At stake: The guard wakes.');
    expect(sent(ui).action).toMatchObject({ type: ACTION_TYPES.REQUEST, character_ids: ['mara'], check: 'skills:stealth', target: 13, stake: 'The guard wakes' });
  });

  it('asks the party, which is every character with a player', async () => {
    expect([...screen.getByLabelText('Who rolls').options].map((o) => o.textContent)).toEqual(['The party', 'Mara', 'Tom']);
    press('Ask');
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(sent(ui).action.character_ids).toEqual(['mara', 'tom']);
    expect(sent(ui).action).not.toHaveProperty('target');
    expect(sent(ui).action).not.toHaveProperty('stake');
  });

  it('stays open when the room did not take it', async () => {
    ui.chat._send.mockResolvedValue(false);
    press('Ask');
    await waitFor(() => expect(ui.chat._send).toHaveBeenCalled());
    expect(close).not.toHaveBeenCalled();
  });

  it.each(['pbta', 'gurps', 'savage-worlds'])('asks for no target in %s, which judges the roll itself', (system) => {
    cleanup();
    form({ system });
    expect(screen.queryByLabelText('Target number')).toBeNull();
  });

  it('opens on the character it was asked from', () => {
    cleanup();
    form({}, 'tom');
    expect(screen.getByLabelText('Who rolls').value).toBe('tom');
  });

  it('is offered by the dice to the GM only', () => {
    cleanup();
    const button = (me) => {
      const view = render(h('div', null, ExtraRolls({ ui: { ...makeUi({ me }), askForRoll: vi.fn() } })));
      const found = view.queryByRole('button', { name: 'Ask for a roll' });
      view.unmount();
      return !!found;
    };
    expect(button(GM)).toBe(true);
    expect(button(PLAYER)).toBe(false);
  });
});

describe('a request for a character who is not here', () => {
  it.each(['skills:stealth', 'attributes:dex'])('shows %s without its name when the character is deleted or not loaded yet', (check) => {
    const ui = makeUi();
    ui.state.characters.clear();
    render(h(RequestCard, { ui, request: request({ check }) }));
    expect(screen.getByText('Roll, target 13')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
