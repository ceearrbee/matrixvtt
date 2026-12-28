/** The guide's text: its limits, who gets which topic, and the search. */
import { describe, it, expect } from 'vitest';
import { CHAPTERS, chaptersFor, searchTopics } from '../ui/table/guide/guide-topics.js';
import { getGameSystemPresets } from '../state/rulesets.js';

const PRESETS = getGameSystemPresets();
const TOPICS = CHAPTERS.flatMap((c) => c.topics);
const view = (isGM, system = 'dnd5e') => chaptersFor({ isGM, system, ruleset: PRESETS[system] });
const idsOf = (chapters) => chapters.flatMap((c) => c.topics).map((t) => t.id);

describe('guide text', () => {
  it('gives every chapter and topic its own id', () => {
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(CHAPTERS.length);
    expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length);
  });

  it.each(TOPICS.map((t) => [t.id, t]))('%s is at most 4 short sentences in plain words', (_id, { title, text, waits = '' }) => {
    expect(text.join(' ').match(/[.!?](\s|$)/g).length).toBeLessThanOrEqual(4);
    for (const line of text) expect(line.length, line).toBeLessThanOrEqual(120);
    expect([title, ...text, waits].join(' ')).not.toMatch(/\bthe table\b|session|thread|homeserver|JSON/i);
  });
});

describe('guide text for writing guides', () => {
  const topic = TOPICS.find((t) => t.id === 'guide-write');

  it('names the buttons it points at, for the GM only', () => {
    const text = topic.text.join(' ');
    for (const label of ['New adventure', 'Edit', 'Import pack']) expect(text).toContain(label);
    expect(topic.for ?? 'gm').toBe('gm');
    expect(idsOf(view(false))).not.toContain('guide-write');
    expect(idsOf(view(true))).toContain('guide-write');
  });

  it('is found by searching for pack', () => {
    expect(searchTopics(view(true), 'pack').map((t) => t.id)).toContain('guide-write');
  });
});

describe('guide text on a touch screen', () => {
  it('offers press and hold wherever it says right-click, since a phone has no right button', () => {
    const lines = TOPICS.flatMap((t) => t.text).filter((line) => /right-click/i.test(line));
    expect(lines.length).toBe(5);
    expect(lines.filter((line) => !/press and hold/i.test(line))).toEqual([]);
  });
});

describe('chaptersFor', () => {
  it.each(Object.keys(PRESETS))('gives a player of %s no GM topic, and no empty chapter', (system) => {
    const chapters = view(false, system);
    expect(chapters.flatMap((c) => c.topics).filter((t) => t.for === 'gm')).toEqual([]);
    expect(chapters.filter((c) => c.for === 'gm' || c.topics.length === 0)).toEqual([]);
  });

  it('collects the topics for players in the last chapter of a GM, without a button', () => {
    const chapters = view(true);
    const last = chapters.at(-1);
    expect(last.title).toBe('What your players see');
    expect(last.topics.map((t) => t.id)).toContain('end-turn');
    expect(last.topics.filter((t) => t.show || t.waits)).toEqual([]);
    expect(new Set(idsOf(chapters)).size).toBe(idsOf(chapters).length);
  });

  it('leaves out what the active ruleset does not have', () => {
    for (const [system, ruleset] of Object.entries(PRESETS)) {
      const ids = idsOf(view(false, system));
      expect(ids.includes('spells'), system).toBe((ruleset.spell_schools ?? []).length > 0);
      expect(ids.includes('beads'), system).toBe(ruleset.action_economy.length > 0);
      expect(ids.includes('advantage'), system).toBe(!!(ruleset.rolls?.advantage || ruleset.rolls?.disadvantage));
    }
    expect(idsOf(view(false, 'fate'))).toEqual(expect.arrayContaining(['pools', 'roll-bonus']));
    expect(idsOf(view(true, 'dnd5e'))).toContain('rulebook');
    expect(idsOf(view(true, 'fate'))).not.toContain('rulebook');
  });

  it('works without a ruleset', () => {
    expect(chaptersFor({ isGM: false }).length).toBeGreaterThan(5);
  });
});

describe('searchTopics', () => {
  const find = (query, isGM = false) => searchTopics(view(isGM), query).map((t) => t.id);

  it('finds a topic by a word that is not in its text', () => {
    expect(find('whisper')).toContain('aside');
    expect(find('INITIATIVE')).toContain('turn-order');
  });
  it('needs every word, and puts title matches first', () => {
    expect(find('turn order')[0]).toBe('turn-order');
    expect(find('turn zebra')).toEqual([]);
  });
  it('finds nothing for blanks, and no GM topic for a player', () => {
    expect(find('  ')).toEqual([]);
    expect(find('fog')).not.toContain('fog');
    expect(find('fog', true)).toContain('fog');
  });
});
