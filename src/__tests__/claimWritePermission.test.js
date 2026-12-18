/**
 * The character write guard refused every player write to a character
 * they did not already own, and claiming is exactly that write, so no
 * player could claim a character.
 */
import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { updateCharacter, updateToken } from '../state/writers/entity-writers.js';

const PLAYER = '@player:hs';
const OTHER = '@other:hs';

function makeSm(character) {
  const doc = new Y.Doc();
  const charactersMap = doc.getMap('characters');
  charactersMap.set(character.id, character);
  return /** @type {any} */ ({
    userId: PLAYER,
    powerLevels: { users: { '@gm:hs': 100 }, users_default: 0 },
    characters: new Map([[character.id, character]]),
    tokens: new Map(),
    yjs: { doc, charactersMap, tokensMap: doc.getMap('tokens') },
  });
}

describe('a player writing a character', () => {
  it('may claim an unclaimed character', async () => {
    const aria = { id: 'chr-aria', name: 'Aria', claimed_by_user_id: null };
    const sm = makeSm(aria);
    await updateCharacter(sm, aria.id, { ...aria, claimed_by_user_id: PLAYER });
    expect(sm.yjs.charactersMap.get(aria.id).claimed_by_user_id).toBe(PLAYER);
  });

  it('may not edit an unclaimed character without claiming it', async () => {
    const aria = { id: 'chr-aria', name: 'Aria', claimed_by_user_id: null };
    const sm = makeSm(aria);
    await expect(updateCharacter(sm, aria.id, { ...aria, name: 'Renamed' })).rejects.toThrow(/Denied/);
  });

  it('may not take a character another player holds', async () => {
    const aria = { id: 'chr-aria', name: 'Aria', claimed_by_user_id: OTHER };
    const sm = makeSm(aria);
    await expect(updateCharacter(sm, aria.id, { ...aria, claimed_by_user_id: PLAYER })).rejects.toThrow(/Denied/);
  });
});

describe('a player writing the token of a character', () => {
  const GM = '@gm:hs';

  function makeTokenSm(character, token) {
    const sm = makeSm(character);
    sm.widgetManager = { userId: PLAYER };
    sm.tokens.set(token.id, token);
    return sm;
  }
  const aria = (by) => ({ id: 'chr-aria', name: 'Aria', claimed_by_user_id: by });
  const tok = (owner, extra = {}) => ({ id: 't1', sheet_id: 'chr-aria', type: 'pc', owner_user_id: owner, col: 2, row: 3, ...extra });

  it('may take over the GM-placed token of the character they hold', async () => {
    const sm = makeTokenSm(aria(PLAYER), tok(GM));
    await updateToken(sm, 't1', { ...tok(GM), owner_user_id: PLAYER });
    expect(sm.yjs.tokensMap.get('t1')).toEqual(tok(PLAYER));
  });

  it('may not take a token whose character another player holds', async () => {
    const sm = makeTokenSm(aria(OTHER), tok(GM));
    await expect(updateToken(sm, 't1', { ...tok(GM), owner_user_id: PLAYER })).rejects.toThrow(/Denied/);
  });

  it('may not take a token whose character nobody holds', async () => {
    const sm = makeTokenSm(aria(null), tok(GM));
    await expect(updateToken(sm, 't1', { ...tok(GM), owner_user_id: PLAYER })).rejects.toThrow(/Denied/);
  });

  it('may not change another field in the write that takes the token', async () => {
    const sm = makeTokenSm(aria(PLAYER), tok(GM));
    await expect(updateToken(sm, 't1', { ...tok(GM), owner_user_id: PLAYER, col: 9 })).rejects.toThrow(/Denied/);
    await expect(updateToken(sm, 't1', { ...tok(GM), owner_user_id: PLAYER, hp_current: 1 })).rejects.toThrow(/Denied/);
  });

  it('may release their own token and nothing else in that write', async () => {
    const sm = makeTokenSm(aria(null), tok(PLAYER));
    await updateToken(sm, 't1', { ...tok(PLAYER), owner_user_id: null });
    expect(sm.yjs.tokensMap.get('t1').owner_user_id).toBeNull();
    const again = makeTokenSm(aria(null), tok(PLAYER));
    await expect(updateToken(again, 't1', { ...tok(PLAYER), owner_user_id: null, col: 9 })).rejects.toThrow(/Denied/);
  });

  it('may not release or hand on a token someone else owns', async () => {
    const sm = makeTokenSm(aria(PLAYER), tok(OTHER));
    await expect(updateToken(sm, 't1', { ...tok(OTHER), owner_user_id: null })).rejects.toThrow(/Denied/);
  });
});
