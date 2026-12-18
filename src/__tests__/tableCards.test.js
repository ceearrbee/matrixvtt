/** Cards of the Table look: which piles a ruleset gives, and why a card has sunk. */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { attributeText, cardPiles, cardTurn, sunkReason } from '../ui/table/cards.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const SPELLS = new Map([
  ['s-bolt', { id: 's-bolt', name: 'Bolt', level: 0, casting_time: '1 action', damage: '1d10' }],
  ['s-step', { id: 's-step', name: 'Step', level: 2, casting_time: '1 bonus action' }],
  ['s-ward', { id: 's-ward', name: 'Ward', level: 1, casting_time: '1 reaction' }],
  ['s-rite', { id: 's-rite', name: 'Rite', level: 0, casting_time: '10 minutes' }],
]);
const HERO = {
  id: 'c-1', type: 'pc', name: 'Mara', attributes: { agility: 8, spirit: 6, cool: 2, careful: 3, dex: 14 },
  actions: [{ name: 'Axe', attack_bonus: 5, damage: '1d8+3' }, { name: 'Second Wind', description: 'Heal a little' }],
  aspects: ['Never leaves a door closed'], fate_points: 1,
  spell_ids: [...SPELLS.keys()], spell_slots: { 1: { total: 1, used: 0 }, 2: { total: 1, used: 1 } },
};
const RAT = { id: 'n-1', type: 'npc', name: 'Rat', attributes: {}, traits: [{ name: 'Keen smell' }], actions: [{ name: 'Bite', attack_bonus: 4, damage: '1d4' }] };
const makeState = (systemConfig) => /** @type {any} */ ({ spells: SPELLS, items: new Map(), settings: { systemConfig } });

const piles = (system, entity = HERO) => cardPiles(makeState(system), entity);
const labels = (system, entity) => piles(system, entity).map((p) => p.label);
const card = (system, name, entity) => piles(system, entity).flatMap((p) => p.cards).find((c) => c.name === name);

const MINE = { mine: true, entry: {} };
const THEIRS = { mine: false, entry: {} };

describe('cardPiles', () => {
  it('reads the piles the ruleset declares and leaves empty ones out', () => {
    expect(labels(ruleset('dnd5e'))).toEqual(['Attacks', 'Spells', 'Moves', 'Checks']);
    expect(labels(ruleset('fate'))).toEqual(['Approaches', 'Aspects', 'Actions', 'Checks']);
    expect(labels(ruleset('savage-worlds'))).toEqual(['Attacks', 'Moves', 'Traits']);
    expect(labels(ruleset('pbta'))).toEqual(['Moves', 'Actions', 'Checks']);
  });

  it('puts two sources with one label in one pile', () => {
    const moves = piles(ruleset('dnd5e')).find((p) => p.label === 'Moves').cards.map((c) => c.name);
    expect(moves).toEqual(expect.arrayContaining(['Second Wind', 'Dodge']));
    expect(moves).not.toContain('Axe');
  });

  it('builds piles from the sheet when a ruleset declares none', () => {
    const custom = {
      attributes: [{ key: 'dex', label: 'Dexterity' }], combat: { common_actions: [{ label: 'Wait' }] },
      character_sheet: { sections: [
        { kind: 'attributes' }, { kind: 'notes' },
        { kind: 'play_actions', groups: [{ label: 'Attacks', source: 'character_actions', filter: 'attack' }, { label: 'Common', source: 'ruleset_common_actions' }] },
      ] },
    };
    expect(labels(custom)).toEqual(['Attacks', 'Common', 'Checks']);
    expect(labels(null)).toEqual([]);
  });

  it('builds a creature its piles from the creature sheet', () => {
    expect(labels(ruleset('dnd5e'), RAT)).toEqual(['Traits', 'Actions', 'Checks']);
  });

  it('gives every card its own id', () => {
    const twins = { ...HERO, actions: [{ name: 'Axe', damage: '1d8' }, { name: 'Axe', damage: '1d8' }] };
    const ids = piles(ruleset('dnd5e'), twins).flatMap((p) => p.cards).map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the piles of every bundled system', () => {
  const READY = JSON.parse(readFileSync(`${process.cwd()}/src/content/ready-characters.json`, 'utf8'));
  const values = (name) => Object.fromEntries(
    piles(ruleset(name), { ...READY[name][0].fields, type: 'pc' }).map((p) => [p.label, [p.cards[0].value, p.cards[0].text]]),
  );

  it.each([
    ['gurps', { Attacks: ['', '2d6+2 cutting. Skill 12. Roll 3d6, hit on 12 or less.'], Checks: ['14', 'Check'] }],
    ['ose', { Attacks: ['+2', '1d8+2 slashing'], Checks: ['+2', 'Check'] }],
    ['opend6', { Attacks: ['5D', '5d6 slashing'], Skills: ['3D', 'Tumbling, flips, and balance.'], Attributes: ['3D', 'Check'] }],
    ['wod', { Attacks: ['8 dice', expect.stringContaining('Pool 8')], Checks: ['4 dice', 'Check'] }],
    ['risus', { Clichés: ['4 dice', 'Check'], Actions: ['4 dice', expect.any(String)], Moves: [undefined, expect.any(String)] }],
  ])('%s', (name, expected) => expect(values(name)).toEqual(expected));

  it('writes an ability number on the sheet as its card does', () => {
    const text = (name) => attributeText(ruleset(name), { value: 4, mod: '+4' });
    expect(['opend6', 'savage-worlds', 'dnd5e'].map(text)).toEqual(['4D', 'd4', '+4']);
  });

  it('names only conditions and fields the ruleset has', () => {
    for (const file of readdirSync(`${process.cwd()}/src/content/rulesets`)) {
      const system = ruleset(file.replace('.json', ''));
      const keys = system.conditions.map((c) => c.key);
      const attributes = system.attributes.map((a) => a.key);
      for (const rule of system.cards.conditions ?? []) {
        expect(keys, file).toContain(rule.condition);
        for (const key of rule.except ?? []) expect(attributes, file).toContain(key);
      }
    }
  });
});

describe('cardTurn', () => {
  const token = { id: 't-1' };
  const order = [{ token_id: 't-2' }, { token_id: 't-1', action_used: true }];
  it('is null outside a fight and for someone who is not in it', () => {
    expect(cardTurn({ active: false, order }, token)).toBeNull();
    expect(cardTurn({ active: true, order, current_index: 0 }, { id: 't-9' })).toBeNull();
    expect(cardTurn({ active: true, order, current_index: 0 }, null)).toBeNull();
  });
  it('says whose turn it is and what is spent', () => {
    expect(cardTurn({ active: true, order, current_index: 0 }, token)).toEqual({ mine: false, entry: order[1] });
    expect(cardTurn({ active: true, order, current_index: 1 }, token).mine).toBe(true);
  });
});

describe('sunkReason', () => {
  const why = (system, name, turn, conditions = [], entity = HERO) => sunkReason(system, card(system, name, entity), turn, conditions);

  it.each([
    ['Axe', null, ''],
    ['Axe', MINE, ''],
    ['Axe', THEIRS, 'On your turn'],
    ['Axe', { mine: true, entry: { action_used: true } }, 'Spent this turn'],
    ['Dodge', THEIRS, 'On your turn'],
    ['Ward', THEIRS, ''],
    ['Ward', { mine: false, entry: { reaction_used: true } }, 'Spent this turn'],
    ['Step', null, 'No slots left'],
    ['Rite', THEIRS, ''],
    ['Second Wind', THEIRS, ''],
    ['Dexterity', THEIRS, ''],
  ])('with an action economy: %s, %o gives "%s"', (name, turn, reason) => {
    expect(why(ruleset('dnd5e'), name, turn)).toBe(reason);
  });

  it('keeps attacks up until one action has held them all', () => {
    const fighter = { ...HERO, attacks_per_action: 2 };
    const turn = (left) => ({ mine: true, entry: { action_used: true, action_used_left: left } });
    expect(why(ruleset('dnd5e'), 'Axe', turn(1), [], fighter)).toBe('');
    expect(why(ruleset('dnd5e'), 'Dodge', turn(1), [], fighter)).toBe('Spent this turn');
    expect(why(ruleset('dnd5e'), 'Axe', turn(0), [], fighter)).toBe('Spent this turn');
    expect(why(ruleset('dnd5e'), 'Axe', turn(1))).toBe('Spent this turn');
  });

  it('keeps cards up all turn where only points run out', () => {
    const fate = ruleset('fate');
    const aspect = 'Never leaves a door closed';
    expect(why(fate, 'Careful', THEIRS)).toBe('');
    expect(why(fate, aspect, THEIRS)).toBe('');
    expect(why(fate, aspect, null, [], { ...HERO, fate_points: 0 })).toBe('No fate points');
  });

  it('sinks attacks off your turn in OSE, as in the other systems without an action economy', () => {
    const ose = ruleset('ose');
    expect(why(ose, 'Axe', THEIRS)).toBe('On your turn');
    expect(why(ose, 'Axe', MINE)).toBe('');
  });

  it('sinks cards under a condition, apart from the one that ends it', () => {
    const sw = ruleset('savage-worlds');
    expect(why(sw, 'Axe', THEIRS)).toBe('On your turn');
    expect(why(sw, 'Agility', THEIRS)).toBe('');
    expect(why(sw, 'Agility', null, ['shaken'])).toBe('You are Shaken');
    expect(why(sw, 'Spirit', null, ['shaken'])).toBe('');
  });

  it.each([
    ['dnd5e', 'Axe', 'incapacitated', 'You are Incapacitated'],
    ['dnd5e', 'Axe', 'paralyzed', 'You are Paralyzed'],
    ['dnd5e', 'Dodge', 'petrified', 'You are Petrified'],
    ['dnd5e', 'Bolt', 'petrified', 'You are Petrified'],
    ['dnd5e', 'Axe', 'stunned', 'You are Stunned'],
    ['dnd5e', 'Axe', 'unconscious', 'You are Unconscious'],
    ['fate', 'Careful', 'taken-out', 'You are Taken Out'],
  ])('sinks %s card %s under %s', (name, cardName, condition, reason) => {
    expect(why(ruleset(name), cardName, null, [condition])).toBe(reason);
  });

  it('leaves the piles a condition does not name ready, so a stunned character can still make a check', () => {
    const dnd = ruleset('dnd5e');
    for (const condition of ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious']) {
      expect(why(dnd, 'Dexterity', null, [condition]), condition).toBe('');
    }
  });

  it('keeps the piles an entry spares, and sinks every other pile', () => {
    const rules = { cards: { conditions: [{ condition: 'dazed', reason: 'Dazed', except_piles: ['Checks'] }] } };
    const plain = { item: { key: 'k' }, cost: null, uses: undefined };
    expect(sunkReason(rules, { ...plain, pile: 'Spells' }, null, ['dazed'])).toBe('Dazed');
    expect(sunkReason(rules, { ...plain, pile: 'Actions' }, null, ['dazed'])).toBe('Dazed');
    expect(sunkReason(rules, { ...plain, pile: 'Checks' }, null, ['dazed'])).toBe('');
    expect(sunkReason({ cards: { conditions: [{ condition: 'dazed', reason: 'Dazed' }] } }, { ...plain, pile: 'Checks' }, null, ['dazed'])).toBe('Dazed');
  });

  it('tags each card with its pile', () => {
    expect(card(ruleset('dnd5e'), 'Axe', HERO)?.pile).toBe('Attacks');
    expect(card(ruleset('dnd5e'), 'Dexterity', HERO)?.pile).toBe('Checks');
  });

  it('never sinks a move', () => {
    const pbta = ruleset('pbta');
    for (const { name } of piles(pbta).flatMap((p) => p.cards)) {
      expect(why(pbta, name, THEIRS)).toBe('');
      // Stunned in PbtA is a -1 debility, which never stops a move.
      expect(why(pbta, name, null, ['stunned'])).toBe('');
    }
  });
});
