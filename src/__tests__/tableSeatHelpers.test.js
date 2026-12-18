/** Pure parts of the seat: whose sheet, its sections, the turn, the beads and the dice on the felt. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { seatEntity, seatToken, seatSections, turnHolder, turnBeads } from '../ui/table/seat.js';
import { activeMapIdSignal } from '../state/signals.js';
import { waitingDice, thrownDice, addDie } from '../ui/table/dice-faces.js';
import { FOG_MODES } from '../utils/ui-constants.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const MARA = { id: 'c-1', type: 'pc', name: 'Mara', player_user_id: '@me:m' };
const PIP = { id: 'c-2', type: 'pc', name: 'Pip', player_user_id: '@other:m' };
const ODO = { id: 'c-3', type: 'pc', name: 'Odo', player_user_id: '@me:m' };
const RAT = { id: 'n-1', type: 'npc', name: 'Rat' };

function makeState({ isGM = false, selected = null, characters = [PIP, MARA], systemConfig = null } = {}) {
  const tokens = new Map([
    ['t-mara', { id: 't-mara', sheet_id: 'c-1', owner_user_id: '@me:m' }],
    ['t-pip', { id: 't-pip', sheet_id: 'c-2', owner_user_id: '@other:m' }],
    ['t-odo', { id: 't-odo', sheet_id: 'c-3', owner_user_id: '@me:m' }],
    ['t-rat', { id: 't-rat', sheet_id: 'n-1' }],
    ['t-hidden', { id: 't-hidden', sheet_id: null, visible: false }],
  ]);
  const map = new Map(characters.map((c) => [c.id, c]));
  const state = /** @type {any} */ ({
    isGM: () => isGM, tokens, characters: map, npcs: new Map([['n-1', RAT]]),
    selectedToken: selected, selectedNPCId: null,
    canEditEntity: (c) => isGM || c.player_user_id === '@me:m',
    isTokenVisibleToPlayer: (t) => t.visible !== false,
    fog: { mode: FOG_MODES.OFF }, widgetManager: { userId: '@me:m' }, settings: { systemConfig },
  });
  state.getCurrentCharacter = () => map.get(tokens.get(state.selectedToken)?.sheet_id) ?? null;
  return state;
}

describe('seatEntity', () => {
  it('keeps a player on their own sheet whatever is selected', () => {
    for (const selected of [null, 't-mara', 't-pip', 't-rat']) expect(seatEntity(makeState({ selected }))).toBe(MARA);
  });
  it('stays on the character last chosen when a foe or the empty map is selected', () => {
    const state = makeState({ characters: [MARA, ODO, PIP], selected: 't-odo' });
    expect(seatEntity(state)).toBe(ODO);
    for (const selected of ['t-rat', 't-pip', null]) {
      state.selectedToken = selected;
      expect(seatEntity(state)).toBe(ODO);
    }
    state.selectedToken = 't-mara';
    expect(seatEntity(state)).toBe(MARA);
  });
  it('gives nothing to a player without a character', () => {
    expect(seatEntity(makeState({ characters: [PIP], selected: 't-pip' }))).toBeNull();
  });
  it('follows the selection for the GM', () => {
    expect(seatEntity(makeState({ isGM: true, selected: 't-pip' }))).toBe(PIP);
    expect(seatEntity(makeState({ isGM: true, selected: 't-rat' }))).toBe(RAT);
    expect(seatEntity(makeState({ isGM: true }))).toBeNull();
  });
});

describe('seatToken', () => {
  const placed = (map_id) => ({ id: `t-${map_id}`, sheet_id: 'c-1', map_id });

  it('prefers the selected token, then the one on the open map', () => {
    const state = makeState();
    state.tokens = new Map([['t-m1', placed('m1')], ['t-m2', placed('m2')]]);
    activeMapIdSignal.value = 'm2';
    expect(seatToken(state, MARA).id).toBe('t-m2');
    state.selectedToken = 't-m1';
    expect(seatToken(state, MARA).id).toBe('t-m1');
    activeMapIdSignal.value = null;
  });
});

describe('seatSections', () => {
  const kinds = (list) => list.map((s) => s.kind);
  it('takes the tracks and the first numbers from the light sections', () => {
    const parts = seatSections(ruleset('dnd5e'), MARA);
    expect(kinds(parts.tracks)).toEqual(['resource_track']);
    expect(parts.stats[0].stats.map((s) => s.label)).toEqual(['AC', 'Speed', 'Init']);
    expect(parts.pools).toEqual([]);
  });
  it('finds the points a system spends', () => {
    expect(seatSections(ruleset('fate'), MARA).pools.map((p) => p.field)).toEqual(['fate_points']);
  });
  it('reads the creature sheet for a creature', () => {
    const custom = { character_sheet: { sections: [] }, npc_sheet: { sections: [{ kind: 'wounds' }] } };
    expect(kinds(seatSections(custom, RAT).tracks)).toEqual(['wounds']);
  });
  it('gives a ruleset without light flags its tracks', () => {
    const custom = { character_sheet: { sections: [{ kind: 'notes' }, { kind: 'resource_track' }, { kind: 'play_actions' }] } };
    const parts = seatSections(custom, MARA);
    expect(kinds(parts.tracks)).toEqual(['resource_track']);
  });
  it('is empty without a ruleset', () => {
    expect(seatSections(null, MARA)).toEqual({ tracks: [], stats: [], pools: [], hasAttributes: false });
  });
});

const fight = (tokenId, extra = {}) => ({
  active: true, current_index: 0, order: [{ token_id: tokenId, name: tokenId, ...extra }, { token_id: 't-mara', name: 'Mara', reaction_used: true }],
});

describe('turnHolder', () => {
  it('is null outside a fight', () => {
    expect(turnHolder(makeState(), { active: false, order: [] }, false)).toBeNull();
  });
  it('lets the owner and the GM end a turn, and nobody else', () => {
    expect(turnHolder(makeState(), fight('t-mara'), true)).toMatchObject({ mine: true, canEnd: true });
    expect(turnHolder(makeState(), fight('t-pip'), false)).toMatchObject({ name: 't-pip', mine: false, canEnd: false });
    expect(turnHolder(makeState({ isGM: true }), fight('t-pip'), false)).toMatchObject({ mine: false, canEnd: true });
    expect(turnHolder(makeState({ isGM: true }), fight('t-rat'), false)).toMatchObject({ mine: true, canEnd: true });
  });
  it('does not name a hidden creature to a player', () => {
    expect(turnHolder(makeState(), fight('t-hidden'), false).name).toBeNull();
    expect(turnHolder(makeState({ isGM: true }), fight('t-hidden'), false).name).toBe('t-hidden');
  });
});

describe('turnBeads', () => {
  const spent = (beads) => beads.map((b) => b.spent);
  it('follows the ruleset', () => {
    const count = (name) => turnBeads(makeState({ systemConfig: ruleset(name) }), fight('t-mara'), true).length;
    expect(count('dnd5e')).toBe(3);
    for (const name of ['fate', 'gurps', 'opend6', 'ose', 'pbta', 'risus', 'savage-worlds', 'wod']) expect(count(name)).toBe(0);
  });
  it('shows the current turn to whoever can end it, and a waiting player their own', () => {
    const systemConfig = ruleset('dnd5e');
    expect(spent(turnBeads(makeState({ systemConfig }), fight('t-mara', { action_used: true }), true))).toEqual([true, false, false]);
    expect(spent(turnBeads(makeState({ systemConfig }), fight('t-pip', { action_used: true }), false))).toEqual([false, false, true]);
  });
});

describe('dice on the felt', () => {
  it('lays out the dice a notation will throw', () => {
    expect(waitingDice('4dF').map((d) => d.sides)).toEqual(['f', 'f', 'f', 'f']);
    expect(waitingDice('{1d8!|1d6!}').map((d) => d.sides)).toEqual(['8', '6']);
    expect(waitingDice('40d6')).toHaveLength(6);
  });
  it('keeps the faces that came up, and dims the one not kept', () => {
    expect(thrownDice({ expression: '2d20kh1+3', results: [4, 17] }).dice.map((d) => [d.text, d.dropped]))
      .toEqual([['4', true], ['17', false]]);
    expect(thrownDice({ expression: '2d20kl1', results: [9, 9] }).dice.map((d) => d.dropped)).toEqual([false, true]);
    expect(thrownDice({ expression: '4dF+1', results: [1, 0, -1, 1] }).dice.map((d) => d.text)).toEqual(['+', '', '−', '+']);
  });
  it('gives each die of a mixed pool its own shape, and says how many more there are', () => {
    expect(thrownDice({ expression: '{1d8!|1d6!}+2', results: [7, 4] }).dice.map((d) => d.sides)).toEqual(['8', '6']);
    expect(thrownDice({ expression: '8d6', results: [1, 2, 3, 4, 5, 6, 1, 2] })).toMatchObject({ more: 2 });
  });
  it('adds a die on a second press and starts over on another face', () => {
    expect(addDie('1d20', 6)).toBe('1d6');
    expect(addDie('1d6', 6)).toBe('2d6');
    expect(addDie('6d6', 6)).toBe('1d6');
  });
});
