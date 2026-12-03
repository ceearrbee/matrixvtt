/**
 * groupByTurn splits the log into turn blocks at turn / round payloads.
 * windowBlocks cuts the blocks to a window of items.
 * Items are newest-first, so a block's header is the oldest thing in it.
 */
import { describe, it, expect } from 'vitest';
import { groupByTurn, windowBlocks } from '../ui/log-turns.js';

let seq = 0;
const entry = (text, action, over = {}) => ({
  kind: 'chat', eventId: `$${text}-${seq++}`, sender: '@gm:hs', text, html: text, ts: '10:00', action, ...over,
});
const act = (type, extra = {}) => ({ v: 1, type, action_id: `id-${seq++}`, ...extra });
const turn = (round, token, over) => ({
  kind: 'action', entry: entry(`turn ${round} ${token}`, act('turn', { round, turn_token_id: token }), over),
});
const local = (round, token) => turn(round, token, { kind: 'combat', eventId: null });
const plain = (text) => ({ kind: 'synth', entry: { kind: 'dice', text, eventId: null } });
const marker = (type) => ({ kind: 'action', entry: entry(type, act(type)) });
const texts = (block) => block.items.map((i) => i.entry.text);

describe('groupByTurn', () => {
  it('makes one block with no header when nothing is a turn', () => {
    const items = [plain('b'), plain('a')];
    const blocks = groupByTurn(items);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ hasHeader: false, round: null, turnTokenId: null });
    expect(blocks[0].items).toEqual(items);
  });

  it('returns no blocks for an empty log', () => {
    expect(groupByTurn([])).toEqual([]);
  });

  it('puts what happened after a turn marker under that turn', () => {
    const blocks = groupByTurn([plain('hit'), turn(1, 'B'), plain('miss'), turn(1, 'A')]);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ hasHeader: true, round: 1, turnTokenId: 'B' });
    expect(texts(blocks[0])).toEqual(['hit']);
    expect(blocks[1]).toMatchObject({ hasHeader: true, round: 1, turnTokenId: 'A' });
    expect(texts(blocks[1])).toEqual(['miss']);
  });

  it('takes the round from each turn payload', () => {
    const blocks = groupByTurn([turn(2, 'A'), plain('x'), turn(1, 'B'), turn(1, 'A')]);
    expect(blocks.map((b) => [b.round, b.turnTokenId])).toEqual([[2, 'A'], [1, 'B'], [1, 'A']]);
  });

  it('keeps entries before combat in a narrative block with no header', () => {
    const blocks = groupByTurn([plain('fight'), turn(1, 'A'), plain('talk')]);
    expect(blocks).toHaveLength(2);
    expect(blocks[1]).toMatchObject({ hasHeader: false });
    expect(texts(blocks[1])).toEqual(['talk']);
  });

  it('does not render the turn entry as an item', () => {
    const blocks = groupByTurn([plain('hit'), turn(1, 'A')]);
    expect(blocks.flatMap((b) => b.items).some((i) => i.entry.text.startsWith('turn'))).toBe(false);
  });

  it('splits at a round payload too', () => {
    const round = { kind: 'action', entry: entry('round 3', act('round', { round: 3 })) };
    const blocks = groupByTurn([plain('x'), round, plain('y')]);
    expect(blocks[0]).toMatchObject({ hasHeader: true, round: 3, turnTokenId: null });
    expect(texts(blocks[0])).toEqual(['x']);
  });

  it('keeps a header-only block for a turn in which nothing happened', () => {
    const blocks = groupByTurn([turn(1, 'B'), turn(1, 'A')]);
    expect(blocks.map((b) => b.items.length)).toEqual([0, 0]);
  });

  it('ends the turn at combat_end so later chat gets no header', () => {
    const blocks = groupByTurn([plain('after'), marker('combat_end'), plain('last hit'), turn(3, 'A')]);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ hasHeader: false });
    expect(texts(blocks[0])).toEqual(['after']);
    expect(blocks[1]).toMatchObject({ hasHeader: true, turnTokenId: 'A' });
    expect(texts(blocks[1])).toEqual(['combat_end', 'last hit']);
  });

  it('keeps the start of a new combat out of the last turn of the old one', () => {
    const blocks = groupByTurn([turn(1, 'X'), plain('order'), marker('combat_start'), plain('between'), turn(3, 'Y')]);
    expect(blocks.map((b) => b.hasHeader)).toEqual([true, false, true]);
    expect(texts(blocks[1])).toEqual(['order', 'combat_start']);
    expect(texts(blocks[2])).toEqual(['between']);
  });

  it('merges neighbouring blocks with no header', () => {
    const blocks = groupByTurn([plain('c'), marker('combat_start'), plain('b'), plain('a')]);
    expect(blocks).toHaveLength(1);
    expect(texts(blocks[0])).toEqual(['c', 'combat_start', 'b', 'a']);
  });

  it('can skip turn splitting for a search result', () => {
    const items = [plain('hit'), turn(1, 'A')];
    const blocks = groupByTurn(items, { split: false });
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ hasHeader: false });
    expect(blocks[0].items).toEqual(items);
  });

  it('gives each header block a key from its payload', () => {
    const blocks = groupByTurn([turn(1, 'B'), turn(1, 'A')]);
    expect(new Set(blocks.map((b) => b.key)).size).toBe(2);
  });
});

describe('groupByTurn local turn rows', () => {
  // A local row is logged from shared state on every client; the room echo of
  // the same turn must not add a second header.
  it('keeps one header when the room echo follows the local row', () => {
    const blocks = groupByTurn([turn(2, 'A'), local(2, 'A'), plain('older')]);
    expect(blocks.filter((b) => b.hasHeader)).toHaveLength(1);
  });

  it('keeps one header when the local row follows the room echo', () => {
    const blocks = groupByTurn([local(2, 'A'), turn(2, 'A'), plain('older')]);
    expect(blocks.filter((b) => b.hasHeader)).toHaveLength(1);
  });

  it('keeps the older marker so an item between the two stays under the header', () => {
    const blocks = groupByTurn([turn(2, 'A'), plain('between'), local(2, 'A')]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ hasHeader: true, round: 2, turnTokenId: 'A' });
    expect(texts(blocks[0])).toEqual(['between']);
  });

  it('shows a local row as the header when no echo arrives', () => {
    const blocks = groupByTurn([plain('hit'), local(2, 'A')]);
    expect(blocks[0]).toMatchObject({ hasHeader: true, round: 2, turnTokenId: 'A' });
  });

  it('does not merge a local row with the echo of a different turn', () => {
    const blocks = groupByTurn([local(2, 'B'), turn(2, 'A')]);
    expect(blocks.map((b) => b.turnTokenId)).toEqual(['B', 'A']);
  });

  it('keeps a stepped-back turn that has no echo', () => {
    // A, B announced, then the GM steps back to A: only a local row exists.
    const blocks = groupByTurn([local(2, 'A'), local(2, 'B'), turn(2, 'B'), local(2, 'A'), turn(2, 'A')]);
    expect(blocks.map((b) => b.turnTokenId)).toEqual(['A', 'B', 'A']);
  });
});

describe('windowBlocks', () => {
  const block = (key, n, hasHeader = true) => ({
    key, hasHeader, round: 1, turnTokenId: key,
    items: Array.from({ length: n }, (_, i) => plain(`${key}${i}`)),
  });

  it('counts items, not blocks', () => {
    const out = windowBlocks([block('a', 4), block('b', 4), block('c', 4)], 6);
    expect(out.total).toBe(12);
    expect(out.blocks.map((b) => b.items.length)).toEqual([4, 2]);
  });

  it('keeps the header on a block that is only partly loaded', () => {
    const out = windowBlocks([block('a', 4), block('b', 4)], 6);
    expect(out.blocks[1]).toMatchObject({ key: 'b', hasHeader: true });
  });

  it('shows the newest items of a cut block', () => {
    const out = windowBlocks([block('a', 5)], 2);
    expect(out.blocks[0].items.map((i) => i.entry.text)).toEqual(['a0', 'a1']);
  });

  it('does not change the block it was given', () => {
    const blocks = [block('a', 5)];
    windowBlocks(blocks, 2);
    expect(blocks[0].items).toHaveLength(5);
  });

  it('counts a header-only block as one so it still shows', () => {
    const out = windowBlocks([block('a', 0), block('b', 0), block('c', 0)], 2);
    expect(out.blocks.map((b) => b.key)).toEqual(['a', 'b']);
    expect(out.total).toBe(3);
  });

  it('returns everything when the window is larger than the log', () => {
    const out = windowBlocks([block('a', 2), block('b', 2)], 60);
    expect(out.blocks.map((b) => b.items.length)).toEqual([2, 2]);
    expect(out.total).toBe(4);
  });
});
