/** Attacks against a defence on the sheet, and damage compared with a resist number. */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolveAttack } from '../ui/attack-modal.js';
import { applyDamage, applyHealing } from '../map/actions/combat.js';
import { describeCard } from '../ui/log-action-cards.js';

const sw = JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/savage-worlds.json`, 'utf8'));
const CUTLASS = { name: 'Cutlass', attack_die: 8, attack_bonus: 0, damage: '1d6+1d6' };

/** @param {{ results?: Array<[number, number[]]>, npc?: any, conditions?: string[], isGM?: boolean }} [opts] */
function setup({ results = [], npc = {}, conditions = [], isGM = true } = {}) {
  const state = {
    isGM: () => isGM, settings: { systemConfig: sw }, widgetManager: { userId: '@gm:m' },
    tokens: new Map([['a', { id: 'a', name: 'Tull' }], ['b', { id: 'b', name: 'Lookout', sheet_id: 'n', conditions }]]),
    characters: new Map(), npcs: new Map([['n', { id: 'n', parry: 5, toughness: 5, wounds_max: 0, ...npc }]]),
    updateToken: vi.fn(async (id, t) => { state.tokens.set(id, t); }), updateNPC: vi.fn(async (id, n) => { state.npcs.set(id, n); }),
    updateCharacter: vi.fn(), sendRoomEvent: vi.fn(async () => {}),
  };
  const formulas = [];
  const ui = /** @type {any} */ ({
    state, chat: { _send: vi.fn(async () => true) }, _toast: vi.fn(), _log: vi.fn(),
    diceRoller: { roll: (f) => { formulas.push(f); const [result, rolls] = results.shift(); return { formula: f, rolls, modifier: 0, result }; } },
  });
  return { ui, state, formulas, said: () => ui.chat._send.mock.calls[0][0], action: () => ui.chat._send.mock.calls[0][1].vtt_action };
}

async function attack(opts, data = CUTLASS) {
  const set = setup(opts);
  const box = document.createElement('div');
  await resolveAttack(set.ui, 'a', 'b', data, box);
  return { ...set, box };
}

describe('an attack', () => {
  it('rolls the attack die of the action and compares with Parry on the sheet', async () => {
    const { formulas, said } = await attack({ results: [[4, [4, 1]]] });
    expect(formulas).toEqual(['{1d8!|1d6!}']);
    expect(said()).toBe('**Tull** attacks **Lookout** and misses.');
  });

  it('falls back to the die the ruleset names', async () => {
    const { formulas } = await attack({ results: [[1, [1, 1]]] }, { name: 'Fists' });
    expect(formulas).toEqual(['{1d4!|1d6!}']);
  });

  it('hits on a trait die of 1 when the wild die carries it', async () => {
    const { said } = await attack({ results: [[5, [1, 5]], [4, [2, 2]]] });
    expect(said()).toBe('**Tull** hits **Lookout** with Cutlass for **4** damage: no effect.');
  });

  it('misses on a critical failure even with a high bonus', async () => {
    const { said, action } = await attack({ results: [[9, [1, 1]]] }, { ...CUTLASS, attack_bonus: 8 });
    expect(said()).toContain('misses');
    expect(action().outcome).toBe('fumble');
  });

  it('adds a die of damage for a raise, and every damage die can explode', async () => {
    const { formulas, said, action, box } = await attack({ results: [[9, [9, 2]], [9, [4, 5]]], npc: { wounds_max: 3 } });
    expect(formulas[1]).toBe('1d6!+1d6!+1d6!');
    expect(said()).toBe('**Tull** hits **Lookout** with Cutlass and a raise for **9** damage: Shaken and 1 wound.');
    expect(action().effect).toBe('Shaken and 1 wound');
    expect(box.textContent).toContain('vs Parry 5');
  });

  it('keeps the first total when a reroll is lower', async () => {
    const { said } = await attack({ results: [[2, [2, 1]], [5, [5]]] }, { ...CUTLASS, best: 5 });
    expect(said()).toContain('hits');
  });

  it('offers nothing to apply when the damage has no effect', async () => {
    const { box } = await attack({ results: [[5, [5, 1]], [4, [4]]] });
    expect(box.querySelector('button')).toBeNull();
    expect(box.textContent).toContain('no effect');
  });
});

describe('damage against Toughness', () => {
  it.each([
    ['below it', 4, {}, [], undefined, []],
    ['at it', 5, { wounds_max: 3 }, [], 0, ['shaken']],
    ['at it, already Shaken', 5, { wounds_max: 3 }, ['shaken'], 1, ['shaken']],
    ['one raise', 9, { wounds_max: 3 }, [], 1, ['shaken']],
    ['one raise, already Shaken', 9, { wounds_max: 3 }, ['shaken'], 1, ['shaken']],
    ['two raises on one wound', 13, { wounds_max: 3, wounds_count: 1 }, [], 3, ['shaken']],
    ['one wound on someone who takes none', 9, { wounds_max: 0 }, [], 1, ['shaken', 'incapacitated']],
    ['past the limit, which defaults to 3', 21, { wounds_max: undefined }, [], 4, ['shaken', 'incapacitated']],
  ])('%s', async (_name, damage, npc, conditions, wounds, after) => {
    const { state } = setup({ npc, conditions });
    await applyDamage({ state }, 'b', damage);
    expect(state.tokens.get('b').conditions).toEqual(after);
    expect(state.tokens.get('b').wounds_count).toBe(wounds);
    if (wounds !== undefined) expect(state.npcs.get('n').wounds_count).toBe(wounds);
  });

  it('heals wounds one by one', async () => {
    const { state } = setup({ npc: { wounds_count: 2 } });
    await applyHealing({ state }, 'b', 1);
    expect(state.npcs.get('n').wounds_count).toBe(1);
    expect(state.tokens.get('b').wounds_count).toBe(1);
  });

  it.each([
    ['to the limit', 4, 1, 3, ['shaken']],
    ['to no wounds', 4, 9, 0, ['shaken']],
    ['but still past the limit', 5, 1, 4, ['shaken', 'incapacitated']],
  ])('healing %s ends Incapacitated and leaves Shaken', async (_name, wounds, amount, after, conditions) => {
    const { state } = setup({ npc: { wounds_max: 3, wounds_count: wounds }, conditions: ['shaken', 'incapacitated'] });
    await applyHealing({ state }, 'b', amount);
    expect(state.npcs.get('n').wounds_count).toBe(after);
    expect(state.tokens.get('b').conditions).toEqual(conditions);
  });

  it('reports false for a wound or a heal whose write failed', async () => {
    const { state } = setup({ npc: { wounds_max: 3, wounds_count: 1 } });
    state.updateToken.mockRejectedValue(new Error('offline'));
    expect(await applyDamage({ state }, 'b', 9)).toBe(false);
    expect(await applyHealing({ state }, 'b', 1)).toBe(false);
  });

  it('leaves the conditions of a token that was not Incapacitated as they were', async () => {
    const { state } = setup({ npc: { wounds_max: 3, wounds_count: 2 }, conditions: ['shaken', 'prone'] });
    await applyHealing({ state }, 'b', 1);
    expect(state.tokens.get('b').conditions).toEqual(['shaken', 'prone']);
  });
});

it('the log card names the effect', () => {
  const card = { type: 'attack', roll: 9, outcome: 'hit', delta: -9, effect: 'Shaken and 1 wound' };
  expect(describeCard(card, { actorName: 'Tull', targetName: 'Lookout', hpLabel: 'HP' }).detail).toBe('9, hit, 9 damage, Shaken and 1 wound');
});
