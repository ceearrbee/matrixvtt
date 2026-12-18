/** The 36 ready-made characters: each fits its ruleset, fills its sheet and deals a hand. */
import { describe, it, expect } from 'vitest';
import ready from '../content/ready-characters.json';
import { getGameSystemPresets } from '../state/rulesets.js';
import { validateCharacter } from '../utils/schemas/actors.js';
import { rollNotation } from '../engine/roll.js';
import { cardPiles } from '../ui/table/cards.js';
import { seatSections, trackSummary } from '../ui/table/seat.js';
import { readyCharacter } from '../ui/table/ready-characters.js';

const presets = getGameSystemPresets();
const build = (entry) => readyCharacter(entry, '@me:m', 'char-1');

it('has four for every bundled ruleset', () => {
  expect(Object.keys(ready).sort()).toEqual(Object.keys(presets).sort());
  for (const list of Object.values(ready)) expect(list).toHaveLength(4);
});

it('offers the same four people in every ruleset, in the same order', () => {
  const people = (list) => list.map((c) => [c.name, c.about]);
  const [first, ...rest] = Object.values(ready).map(people);
  expect(new Set(first.map(([name]) => name)).size).toBe(4);
  for (const list of rest) expect(list).toEqual(first);
});

it('keeps the text plain', () => {
  expect(JSON.stringify(ready)).not.toMatch(new RegExp('[\\u2013\\u2014]'));
});

for (const [slug, ruleset] of Object.entries(presets)) {
  describe(slug, () => {
    for (const entry of ready[slug]) {
      const character = build(entry);

      it(`${entry.name} passes the validator and belongs to the player`, () => {
        expect(validateCharacter(character, ruleset)).toBe(true);
        expect(character.player_user_id).toBe('@me:m');
        expect(entry.about.length).toBeLessThanOrEqual(60);
      });

      it(`${entry.name} has every attribute, inside its range`, () => {
        expect(Object.keys(character.attributes).sort()).toEqual(ruleset.attributes.map((a) => a.key).sort());
        for (const { key, min = -99, max = 99 } of ruleset.attributes) {
          expect(character.attributes[key]).toBeGreaterThanOrEqual(min);
          expect(character.attributes[key]).toBeLessThanOrEqual(max);
        }
      });

      it(`${entry.name} fills the tracks and pools on the sheet`, () => {
        for (const s of ruleset.character_sheet.sections) {
          if (s.kind === 'resource_track') {
            expect(character[s.current_field], s.id).toBeGreaterThan(0);
            expect(character[s.current_field]).toBe(character[s.max_field]);
          }
          if (s.kind === 'resource_pool') expect(character[s.field], s.field).toBeTypeOf('number');
        }
        expect(trackSummary(seatSections(ruleset, character).tracks, character)?.max).toBeGreaterThan(0);
      });

      it(`${entry.name} names only skills the ruleset has`, () => {
        const known = (ruleset.skills ?? []).map((s) => s.key);
        const used = [...Object.keys(character.skills ?? {}), ...(character.skill_proficiencies ?? []), ...(character.skill_expertise ?? [])];
        expect(used.filter((k) => !known.includes(k))).toEqual([]);
      });

      it(`${entry.name} has a hand with an attack whose damage rolls`, () => {
        const state = { settings: { systemConfig: ruleset }, items: new Map(), spells: new Map() };
        const cards = cardPiles(state, character).flatMap((p) => p.cards);
        expect(cards.filter((c) => c.source === 'character_actions').length).toBeGreaterThanOrEqual(2);
        for (const { damage } of character.actions) if (damage) expect(rollNotation(damage).total).toBeTypeOf('number');
      });
    }
  });
}
