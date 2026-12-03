/**
 * buildLogItems is the log-panel filter + thread-group + author-group
 * pipeline, extracted out of LogPanel.jsx so it can be tested without a
 * DOM and memoized in the component. These tests pin the behaviour the
 * inline version had.
 */

import { describe, it, expect } from 'vitest';
import { buildLogItems, entryMatchesFilter } from '../ui/log-grouping.js';

function chat(id, sender, text, ts = '10:00') {
  return { kind: 'chat', eventId: id, sender, text, html: text, ts };
}

describe('entryMatchesFilter', () => {
  it('matches by icon per filter name', () => {
    expect(entryMatchesFilter({ kind: 'chat' }, 'chat')).toBe(true);
    expect(entryMatchesFilter({ kind: 'dice' }, 'chat')).toBe(false);
    expect(entryMatchesFilter({ kind: 'dice' }, 'dice')).toBe(true);
    expect(entryMatchesFilter({ kind: 'combat' }, 'combat')).toBe(true);
    expect(entryMatchesFilter({ kind: 'combat' }, 'combat')).toBe(true);
    expect(entryMatchesFilter({ kind: 'map' }, 'map')).toBe(true);
  });

  it('passes everything through for the all filter', () => {
    expect(entryMatchesFilter({ kind: 'dice' }, 'all')).toBe(true);
    expect(entryMatchesFilter({ kind: 'chat' }, 'all')).toBe(true);
  });
});

describe('buildLogItems', () => {
  it('filters by case-insensitive search over entry text', () => {
    const log = [chat('a', '@a:s', 'Hello there'), chat('b', '@b:s', 'goblin ambush')];
    const { items } = buildLogItems(log, 'all', 'GOBLIN');
    const texts = items.flatMap((i) => (i.entries ?? [i.entry]).map((e) => e.text));
    expect(texts).toEqual(['goblin ambush']);
  });

  it('groups consecutive entries from one sender inside the time window', () => {
    const log = [
      chat('a', '@a:s', 'one', '10:00'),
      chat('b', '@a:s', 'two', '10:02'),
      chat('c', '@b:s', 'three', '10:03'),
    ];
    const { items } = buildLogItems(log, 'all', '');
    expect(items).toHaveLength(2);
    expect(items[0].entries.map((e) => e.text)).toEqual(['one', 'two']);
    expect(items[1].entries.map((e) => e.text)).toEqual(['three']);
  });

  it('splits a group when the sender exceeds the grouping window', () => {
    const log = [
      chat('a', '@a:s', 'one', '10:00'),
      chat('b', '@a:s', 'two', '11:30'),
    ];
    const { items } = buildLogItems(log, 'all', '');
    expect(items).toHaveLength(2);
  });

  it('routes replies into threads keyed by their root event id', () => {
    const log = [
      chat('root', '@a:s', 'root msg'),
      { ...chat('r1', '@b:s', 'a reply'), threadOf: 'root' },
    ];
    const { items, threads } = buildLogItems(log, 'all', '');
    expect(Object.keys(threads)).toEqual(['root']);
    expect(threads.root.map((e) => e.text)).toEqual(['a reply']);
    expect(items).toHaveLength(1);
  });

  it('flattens orphan replies whose root is not in the filtered set', () => {
    const log = [{ ...chat('r1', '@b:s', 'orphan reply'), threadOf: 'missing' }];
    const { items, threads } = buildLogItems(log, 'all', '');
    expect(threads).toEqual({});
    expect(items).toHaveLength(1);
  });

  it('never groups synthetic entries with chat', () => {
    const log = [
      chat('a', '@a:s', 'one'),
      { kind: 'dice', eventId: 'd', sender: '@a:s', text: 'rolled 17', html: 'r', ts: '10:00' },
      chat('b', '@a:s', 'two'),
    ];
    const { items } = buildLogItems(log, 'all', '');
    expect(items.map((i) => i.kind)).toEqual(['group', 'synth', 'group']);
  });

  it('tolerates a missing log', () => {
    expect(buildLogItems(undefined, 'all', '')).toEqual({ items: [], threads: {} });
  });
});

describe('action entries', () => {
  const action = (type, id = 'a1') => ({ v: 1, type, action_id: id });
  const echo = (id, type, over = {}) => ({ ...chat(id, '@gm:s', id), action: action(type, id), ...over });

  it('stand alone and interrupt an open chat group', () => {
    const log = [
      chat('c', '@gm:s', 'after', '10:03'),
      echo('d', 'damage'),
      chat('b', '@gm:s', 'before', '10:01'),
    ];
    const { items } = buildLogItems(log, 'all', '');
    expect(items.map((i) => i.kind)).toEqual(['group', 'action', 'group']);
    expect(items[1].entry.action.type).toBe('damage');
  });

  it('count as combat for the combat filter, not as chat', () => {
    const damage = echo('d', 'damage');
    expect(entryMatchesFilter(damage, 'combat')).toBe(true);
    expect(entryMatchesFilter(damage, 'chat')).toBe(false);
  });

  it('count a roll as dice', () => {
    const roll = echo('r', 'roll');
    expect(entryMatchesFilter(roll, 'dice')).toBe(true);
    expect(entryMatchesFilter(roll, 'combat')).toBe(false);
  });

  it('a local turn row with an action stays in the combat filter', () => {
    const row = { kind: 'combat', eventId: null, text: 'Round 1', html: 'Round 1', ts: '10:00', action: action('turn') };
    expect(entryMatchesFilter(row, 'combat')).toBe(true);
  });

  it('are found by search over their text', () => {
    const log = [echo('Zombie takes 8 damage', 'damage'), chat('x', '@a:s', 'unrelated')];
    const { items } = buildLogItems(log, 'all', 'zombie');
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('action');
  });
});
