/** Points spent on a roll that is already on the felt, and what each check says about its result. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { Hand } from '../ui/table/Hand.jsx';
import { DiceTray } from '../ui/table/DiceTray.jsx';
import { rollAttributeCheck, rollSkillCheck, fireFormulaRoll, expandFormula } from '../ui/dice-helpers.js';
import { handleDiceRollResult } from '../ui/state-updater.js';
import { postDiceRollToChat } from '../chat/announcements.js';
import { rollVisibilitySignal } from '../state/ui-signals.js';
import { VTT_EVENTS } from '../utils/constants.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const hero = () => ({ id: 'c-1', type: 'pc', name: 'Tull', attributes: { spirit: 6, careful: 2 }, bennies: 2, fate_points: 2, aspects: ['Light sleeper'] });

/** @param {string} system @param {Array<[number, number[]]>} results */
function makeUi(system, results) {
  const character = hero();
  const ui = /** @type {any} */ ({
    state: { isGM: () => false, map: null, tokens: new Map(), items: new Map(), spells: new Map(), settings: { systemConfig: ruleset(system) } },
    widgetManager: { userId: '@me:m' }, chat: { announceMessage: vi.fn(async () => true) }, _log: vi.fn(), _toast: vi.fn(), rollDice: vi.fn(),
    diceRoller: { roll: (formula) => { const [result, rolls] = results.shift(); return { formula, rolls, modifier: 0, result }; } },
    _calcModifier: () => 0, patchEntity: vi.fn((_id, patch) => Object.assign(character, patch)),
    _getRollFormula: (k) => ui.state.settings.systemConfig.rolls[k], _expandFormula: (t, c) => expandFormula(ui, t, c),
    _fireFormulaRoll: (f, l, c) => fireFormulaRoll(ui, f, l, c),
  });
  ui.rollAttributeCheck = (...args) => rollAttributeCheck(ui, ...args);
  return { ui, character };
}

const heard = [];
const onRoll = (e) => heard.push(e.detail);

function mount(system, results) {
  window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
  const { ui, character } = makeUi(system, results);
  const tree = () => h('div', null, [h(Hand, { ui, entity: { ...character } }), h(DiceTray, { ui, entity: character, color: '' })]);
  const view = render(tree());
  return { ui, character, ...view, again: () => view.rerender(tree()) };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  heard.length = 0;
  rollVisibilitySignal.value = 'public';
  window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
});

describe('a check', () => {
  it('names its result and the text of the band that was rolled', () => {
    window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
    const { ui, character } = makeUi('pbta', [[11, [5, 6]], [8, [4, 4]], [3, [1, 2]]]);
    for (let i = 0; i < 3; i += 1) rollSkillCheck(ui, 'Use Force', 0, character);
    expect(heard.map((r) => r.label)).toEqual(['Use Force check, full hit', 'Use Force check, partial hit', 'Use Force check, miss']);
    const { results } = ruleset('pbta').skills.find((s) => s.label === 'Use Force');
    expect(heard.map((r) => r.text)).toEqual([results.full, results.partial, results.miss]);
  });

  it('puts the text in the log and in the chat message', async () => {
    const detail = { expression: '2d6', results: [5, 6], modifiers: 0, total: 11, label: 'Use Force', text: 'You <take> it.', visibility: 'self' };
    const ui = /** @type {any} */ ({ _log: vi.fn(), state: {}, updateDiceResult: vi.fn() });
    await handleDiceRollResult(ui, { detail });
    expect(ui._log.mock.calls[0][1]).toContain('You &lt;take&gt; it.');
    const chat = /** @type {any} */ ({ state: { getCurrentCharacter: () => ({ name: 'Hanne' }) }, _send: vi.fn() });
    await postDiceRollToChat(chat, detail);
    expect(chat._send.mock.calls[0][0]).toBe('Hanne rolled 2d6 [Use Force]: **11** (5, 6). You <take> it.');
  });

  it('ends with "played anyway"', () => {
    window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
    const { ui, character } = makeUi('savage-worlds', [[4, [4, 2]]]);
    rollAttributeCheck(ui, 'Spirit', 6, character, 'played anyway');
    expect(heard[0]).toMatchObject({ expression: '{1d6!|1d6!}', label: 'Spirit check, success, played anyway' });
  });
});

describe('a reroll', () => {
  const spend = (view) => view.queryByRole('button', { name: 'Spend a benny, roll again' });
  const rollSpirit = (view) => act(() => view.ui.rollAttributeCheck('Spirit', 6, view.character));

  const pressSpend = (view) => act(async () => {
    fireEvent.click(spend(view));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it('costs a point and replaces a lower total', async () => {
    const view = mount('savage-worlds', [[3, [3, 2]], [8, [8, 1]]]);
    expect(spend(view)).toBeNull();
    rollSpirit(view);
    await pressSpend(view);
    expect(view.character.bennies).toBe(1);
    expect(heard[1]).toMatchObject({ total: 8, label: 'Spirit check, spends a benny, success, 1 raise, the new total is 8' });
    expect(view.container.querySelector('.felt__total').textContent).toBe('8');
  });

  it('lets the first roll stand when it rolls lower', async () => {
    const view = mount('savage-worlds', [[5, [5, 2]], [2, [2, 1]]]);
    rollSpirit(view);
    await pressSpend(view);
    expect(heard[1]).toMatchObject({ total: 2, label: 'Spirit check, spends a benny, success, the total stays 5' });
    expect(view.container.querySelector('.felt__total').textContent).toBe('5');
  });

  it('keeps the audience of the first roll', async () => {
    const view = mount('savage-worlds', [[5, [5, 2]], [2, [2, 1]]]);
    rollVisibilitySignal.value = 'hidden';
    rollSpirit(view);
    rollVisibilitySignal.value = 'public';
    await pressSpend(view);
    expect(heard[1].visibility).toBe('hidden');
  });

  it('does not roll again, and shows an error, when the point cannot be spent', async () => {
    const view = mount('savage-worlds', [[3, [3, 2]], [8, [8, 1]]]);
    expectConsoleError('[ErrorNotification] [state_write] Failed to spend the point');
    expectConsoleError('[ErrorNotification] Original error: Error: denied');
    const errors = [];
    const onError = (e) => errors.push(e.detail.message);
    window.addEventListener(VTT_EVENTS.ERROR, onError);
    rollSpirit(view);
    view.ui.patchEntity = vi.fn().mockRejectedValue(new Error('denied'));
    await pressSpend(view);
    window.removeEventListener(VTT_EVENTS.ERROR, onError);
    expect(heard).toHaveLength(1);
    expect(errors).toHaveLength(1);
    expect(view.character.bennies).toBe(2);
  });

  it('is not offered after a critical failure, without points, or for another roll', () => {
    const failed = mount('savage-worlds', [[1, [1, 1]]]);
    rollSpirit(failed);
    expect(spend(failed)).toBeNull();
    cleanup();
    const broke = mount('savage-worlds', [[3, [3, 2]]]);
    broke.character.bennies = 0;
    rollSpirit(broke);
    expect(spend(broke)).toBeNull();
    cleanup();
    const plain = mount('savage-worlds', [[3, [3]]]);
    act(() => { fireFormulaRoll(plain.ui, '1d6', ''); });
    expect(spend(plain)).toBeNull();
  });
});

describe('an aspect', () => {
  const card = (view) => view.getByRole('button', { name: /^Light sleeper/ });
  const openAspects = (view) => fireEvent.click(view.getByRole('button', { name: /^Aspects \d/ }));

  it('adds to the roll on the felt and names the new total', async () => {
    const view = mount('fate', [[3, [1, 0, 0, 0]]]);
    openAspects(view);
    act(() => view.ui.rollAttributeCheck('Careful', 2, view.character));
    expect(card(view).textContent).toContain('Adds to your roll of 3');
    fireEvent.click(card(view));
    expect(view.character.fate_points).toBe(1);
    expect(view.character.pending_modifiers).toBeUndefined();
    expect(view.ui.chat.announceMessage.mock.calls[0][0]).toMatch(/invokes \[Light sleeper\] for \+2, the new total is 5$/);
    expect(view.container.querySelector('.felt__total').textContent).toBe('5');
    // A card ignores a second press until its first play has finished.
    await act(async () => {});
    view.again();
    fireEvent.click(card(view));
    expect(view.ui.chat.announceMessage.mock.calls[1][0]).toMatch(/the new total is 7$/);
  });

  it('keeps the total of a GM-only roll out of the public message', () => {
    rollVisibilitySignal.value = 'hidden';
    const view = mount('fate', [[3, [1, 0, 0, 0]]]);
    openAspects(view);
    act(() => view.ui.rollAttributeCheck('Careful', 2, view.character));
    fireEvent.click(card(view));
    expect(view.ui.chat.announceMessage.mock.calls[0][0]).not.toContain('total');
    expect(view.ui._log.mock.calls[0][1]).toContain('the new total is 5');
  });

  it('waits for the next roll when the felt is clear', () => {
    const view = mount('fate', [[3, [1, 0, 0, 0]]]);
    openAspects(view);
    act(() => view.ui.rollAttributeCheck('Careful', 2, view.character));
    fireEvent.click(view.getByRole('button', { name: 'Pick d6' }));
    fireEvent.click(card(view));
    expect(view.character.pending_modifiers).toEqual([{ value: 2, source: 'Light sleeper' }]);
  });
});
