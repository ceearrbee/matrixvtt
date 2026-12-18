/** Help text names what is on screen. The old object names stay only in the search words of a topic. */
import { describe, it, expect } from 'vitest';
import { CHAPTERS } from '../ui/table/guide/guide-topics.js';
import { tableTourFor } from '../ui/table/guide/table-tour.js';
import { TABLE_HINT, tableHintSteps } from '../ui/table/guide/table-hints.js';

const both = [true, false];
const steps = [
  ...both.flatMap((isGM) => both.flatMap((phone) => tableTourFor({ isGM, phone }))),
  ...Object.values(TABLE_HINT).flatMap((id) => both.flatMap((phone) => both.flatMap((beads) => tableHintSteps(id, { phone, beads })))),
];
const topics = CHAPTERS.flatMap((c) => c.topics);

describe('words of the Table look', () => {
  it('names no felt, brass marker or bead', () => {
    const said = [...steps.flatMap((s) => [s.title, s.body]), ...topics.flatMap((t) => [t.title, ...t.text])];
    expect(said.filter((line) => /\b(felt|brass|marker|beads?)\b/i.test(line))).toEqual([]);
  });

  it('still finds a topic by the old names', () => {
    const words = topics.map((t) => t.words).join(' ');
    for (const old of ['felt', 'brass', 'beads']) expect(words).toContain(old);
  });

  it('sends the GM to the menu for the people list', () => {
    expect(topics.find((t) => t.id === 'remove-person').text.join(' ')).toMatch(/menu/);
  });
});
