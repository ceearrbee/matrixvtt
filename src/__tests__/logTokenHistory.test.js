/**
 * historyForToken picks the log items that involve one token. The items are
 * the log's own merged items (cards and plain action rows), newest first.
 */
import { describe, it, expect } from 'vitest';
import { mergeActionCards } from '../ui/log-action-cards.js';
import {
  HISTORY_LIMIT, historyForToken, describeHistoryItem, tokenIdForSheet,
} from '../ui/log-token-history.js';

const entry = (id, action, over = {}) => ({
  kind: 'chat', eventId: `$${id}`, sender: '@gm:hs', text: `text ${id}`, html: id, ts: '10:00', action, ...over,
});
const item = (id, action, over) => ({ kind: 'action', entry: entry(id, action, over) });
const act = (type, action_id, extra = {}) => ({ v: 1, type, action_id, ...extra });

const condition = (id, extra, over) => item(id, act('condition', id, extra), over);
const attack = (id, extra = {}) => act('attack', id, {
  actor_token_id: 'ireena', target_token_id: 'zombie',
  roll: { total: 17 }, outcome: 'hit', delta: -8, ...extra,
});
const damage = (id, extra = {}) => act('damage', id, {
  target_token_id: 'zombie', delta: -8, hp: { after: 14, max: 22 }, ...extra,
});

describe('historyForToken', () => {
  it('keeps items where the token is the actor', () => {
    const items = [condition('c1', { actor_token_id: 'ireena' }), condition('c2', { actor_token_id: 'zombie' })];
    expect(historyForToken(items, 'ireena').map((i) => i.entry.eventId)).toEqual(['$c1']);
  });

  it('keeps items where the token is the target', () => {
    const items = [condition('c1', { target_token_id: 'ireena' }), condition('c2', { target_token_id: 'zombie' })];
    expect(historyForToken(items, 'zombie').map((i) => i.entry.eventId)).toEqual(['$c2']);
  });

  it('skips items that name neither side, and items with no ids at all', () => {
    const items = [condition('c1', {}), condition('c2', { actor_token_id: 'bat', target_token_id: 'wolf' })];
    expect(historyForToken(items, 'ireena')).toEqual([]);
  });

  it('keeps the newest-first order of the log', () => {
    const items = [
      condition('new', { target_token_id: 'zombie' }),
      condition('mid', { actor_token_id: 'zombie' }),
      condition('old', { target_token_id: 'zombie' }),
    ];
    expect(historyForToken(items, 'zombie').map((i) => i.entry.eventId)).toEqual(['$new', '$mid', '$old']);
  });

  it('returns the newest 10 of a longer history', () => {
    const items = Array.from({ length: 15 }, (_, i) => condition(`c${i}`, { target_token_id: 'zombie' }));
    const out = historyForToken(items, 'zombie');
    expect(HISTORY_LIMIT).toBe(10);
    expect(out).toHaveLength(10);
    expect(out[0].entry.eventId).toBe('$c0');
    expect(out[9].entry.eventId).toBe('$c9');
  });

  it('counts an attack and its damage as one merged card, found from either side', () => {
    const merged = mergeActionCards([item('dmg', damage('a1')), item('atk', attack('a1'))]);
    expect(historyForToken(merged, 'zombie')).toHaveLength(1);
    expect(historyForToken(merged, 'ireena')).toHaveLength(1);
    expect(historyForToken(merged, 'bat')).toHaveLength(0);
  });

  it('ignores chat groups, synthetic rows and scene cards', () => {
    const e = entry('x', null, { actor_token_id: 'zombie' });
    const items = [
      { kind: 'group', sender: '@a:hs', head: e, entries: [e] },
      { kind: 'synth', entry: e },
      { kind: 'scene', entry: e },
    ];
    expect(historyForToken(items, 'zombie')).toEqual([]);
  });

  it('returns nothing without a token id or a list', () => {
    expect(historyForToken([condition('c1', { target_token_id: 'zombie' })], null)).toEqual([]);
    expect(historyForToken(undefined, 'zombie')).toEqual([]);
  });
});

describe('describeHistoryItem', () => {
  const names = { actorName: 'Ireena', targetName: 'Zombie', hpLabel: 'HP' };

  it('uses the card sentence for an attack', () => {
    const [card] = mergeActionCards([item('dmg', damage('a1')), item('atk', attack('a1'))]);
    expect(describeHistoryItem(card, names)).toEqual({
      key: 'a1',
      lead: 'Ireena attacks Zombie',
      detail: '17, hit, 8 damage, 22 to 14 HP',
      ts: '10:00',
    });
  });

  it('shows no defense or HP numbers the payload left out', () => {
    const [card] = mergeActionCards([
      item('dmg', damage('a1', { hp: undefined })),
      item('atk', attack('a1', { roll: { total: 17 } })),
    ]);
    const { detail } = describeHistoryItem(card, names);
    expect(detail).toBe('17, hit, 8 damage');
    expect(detail).not.toMatch(/vs|HP/);
  });

  it('falls back to the original message when a card cannot be described', () => {
    const [card] = mergeActionCards([item('atk', attack('a1'))]);
    const out = describeHistoryItem(card, { actorName: null, targetName: null, hpLabel: 'HP' });
    expect(out).toMatchObject({ key: 'a1', lead: 'text atk', detail: '', ts: '10:00' });
  });

  it('decodes the escaped entities in the fallback text', () => {
    const [card] = mergeActionCards([item('atk', attack('a1'), { text: 'Bran&#39;s hit &amp; run' })]);
    const out = describeHistoryItem(card, { actorName: null, targetName: null, hpLabel: 'HP' });
    expect(out.lead).toBe("Bran's hit & run");
    expect(describeHistoryItem(condition('c1', { target_token_id: 'zombie' }, { text: 'a &lt; b' }), names).lead).toBe('a < b');
  });

  it('uses the message text for a plain action row', () => {
    const out = describeHistoryItem(condition('c1', { target_token_id: 'zombie' }), names);
    expect(out).toEqual({ key: 'c1', lead: 'text c1', detail: '', ts: '10:00' });
  });
});

describe('tokenIdForSheet', () => {
  const tokens = new Map([
    ['t1', { id: 't1', sheet_id: 'npc-gob' }],
    ['t2', { id: 't2', sheet_id: 'npc-gob' }],
    ['t3', { id: 't3', sheet_id: 'chr-aria' }],
  ]);

  it('prefers the selected token when it belongs to the sheet', () => {
    expect(tokenIdForSheet(tokens, 'npc-gob', 't2')).toBe('t2');
  });

  it('ignores a selected token that belongs to another sheet', () => {
    expect(tokenIdForSheet(tokens, 'npc-gob', 't3')).toBe('t1');
  });

  it('is null when no token carries the sheet', () => {
    expect(tokenIdForSheet(tokens, 'npc-none', null)).toBeNull();
    expect(tokenIdForSheet(undefined, 'npc-gob', null)).toBeNull();
  });
});
