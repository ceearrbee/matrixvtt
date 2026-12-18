/**
 * Direct unit tests for state/reader.js - pure read helpers that the
 * UI and writers both depend on. Locks in:
 *  - GM detection
 *  - canEditEntity / canMoveToken permission rules (incl. initiative)
 *  - getActiveMap fallback when settings points at a tombstoned id
 *  - isTokenVisibleToPlayer fog-of-war logic
 */
import { describe, it, expect } from 'vitest';
import {
  isGM,
  canEditEntity,
  canMoveToken,
  hasTokenForSheet,
  getCurrentCharacter,
  getActiveMap,
  isTokenVisibleToPlayer,
  getMyPowerLevel,
  canSendStateEventType,
  canSendRoomEventType,
  canSpeakAsToken,
  userOwnsToken,
  powerLevelOf,
  currentTurnTokenId,
} from '../reader.js';
import { EVENT_TYPES } from '../../utils/constants.js';
import { FOG_MODES } from '../../utils/ui-constants.js';
import { fogSignal } from '../signals.js';

function makeSm({ userId = '@me:m', gms = [], tokens = new Map(), maps = new Map(), fog = { mode: FOG_MODES.REVEALED, revealed: [] }, initiative = { active: false } } = {}) {
  return {
    settings: { gm_user_ids: gms },
    powerLevels: { users: Object.fromEntries(gms.map((id) => [id, 50])) },
    widgetManager: { userId },
    tokens,
    characters: new Map(),
    npcs: new Map(),
    spells: new Map(),
    maps,
    fog,
    initiative,
    activeMapId: null,
    selectedToken: null,
    selectedCharacterId: null,
    selectedNPCId: null,
  };
}

describe('isGM', () => {
  it('is true at power level 50 or above', () => {
    expect(isGM(makeSm({ userId: '@gm:m', gms: ['@gm:m'] }))).toBe(true);
    const creator = makeSm({ userId: '@creator:m' });
    creator.powerLevels = { users: { '@creator:m': 100 } };
    expect(isGM(creator)).toBe(true);
  });
  it('is false below power level 50', () => {
    expect(isGM(makeSm({ userId: '@p:m', gms: ['@gm:m'] }))).toBe(false);
  });
  it('ignores gm_user_ids - a forged roster entry grants nothing', () => {
    const sm = makeSm({ userId: '@attacker:m' });
    sm.settings.gm_user_ids = ['@attacker:m'];
    expect(isGM(sm)).toBe(false);
  });
  it('is false when power levels have not arrived or userId is missing', () => {
    expect(isGM({ powerLevels: null, widgetManager: { userId: '@x:m' } })).toBe(false);
    expect(isGM(makeSm({ userId: undefined, gms: ['@gm:m'] }))).toBe(false);
  });
  it('does not recurse when sm delegates isGM to reader.isGM (StateManager pattern)', () => {
    const sm = makeSm({ userId: '@gm:m', gms: ['@gm:m'] });
    sm.isGM = function() { return isGM(this); };
    expect(isGM(sm)).toBe(true);
    expect(sm.isGM()).toBe(true);
  });
});

describe('canEditEntity', () => {
  it('allows GMs to edit anything', () => {
    const sm = makeSm({ userId: '@gm:m', gms: ['@gm:m'] });
    expect(canEditEntity(sm, { player_user_id: '@other:m' })).toBe(true);
  });
  it('allows the owning player', () => {
    const sm = makeSm({ userId: '@p:m' });
    expect(canEditEntity(sm, { player_user_id: '@p:m' })).toBe(true);
  });
  it('allows a player who has claimed the entity', () => {
    const sm = makeSm({ userId: '@p:m' });
    expect(canEditEntity(sm, { claimed_by_user_id: '@p:m' })).toBe(true);
  });
  it('denies an unrelated player', () => {
    const sm = makeSm({ userId: '@other:m' });
    expect(canEditEntity(sm, { player_user_id: '@p:m' })).toBe(false);
  });
});

describe('canMoveToken', () => {
  function smWithToken(token, opts = {}) {
    const tokens = new Map([['t1', token]]);
    return makeSm({ tokens, ...opts });
  }

  it('returns false when the token does not exist', () => {
    expect(canMoveToken(makeSm(), 'missing')).toBe(false);
  });

  it('lets the GM move any token', () => {
    const sm = smWithToken({ owner_user_id: '@p:m' }, { userId: '@gm:m', gms: ['@gm:m'] });
    expect(canMoveToken(sm, 't1')).toBe(true);
  });

  it('lets the owner move their own token outside combat', () => {
    const sm = smWithToken({ owner_user_id: '@p:m' }, { userId: '@p:m' });
    expect(canMoveToken(sm, 't1')).toBe(true);
  });

  it('denies non-owners', () => {
    const sm = smWithToken({ owner_user_id: '@p:m' }, { userId: '@other:m' });
    expect(canMoveToken(sm, 't1')).toBe(false);
  });

  it('during active combat, only the player whose turn it is can move their token', () => {
    const tokens = new Map([['t1', { owner_user_id: '@p:m' }]]);
    const initiative = { active: true, current_index: 0, order: [{ token_id: 't1' }, { token_id: 't2' }] };
    const onTurn = makeSm({ userId: '@p:m', tokens, initiative });
    expect(canMoveToken(onTurn, 't1')).toBe(true);

    const offTurn = makeSm({
      userId: '@p:m',
      tokens,
      initiative: { ...initiative, current_index: 1 },
    });
    expect(canMoveToken(offTurn, 't1')).toBe(false);
  });
});

describe('hasTokenForSheet / getCurrentCharacter', () => {
  it('hasTokenForSheet detects a token with the matching sheet_id', () => {
    const sm = makeSm({ tokens: new Map([['t1', { sheet_id: 'c1' }]]) });
    expect(hasTokenForSheet(sm, 'c1')).toBe(true);
    expect(hasTokenForSheet(sm, 'c-other')).toBe(false);
  });

  it('getCurrentCharacter resolves via selectedToken.sheet_id', () => {
    const sm = makeSm({ tokens: new Map([['t1', { sheet_id: 'c1' }]]) });
    sm.characters.set('c1', { name: 'Aria' });
    sm.selectedToken = 't1';
    expect(getCurrentCharacter(sm)).toEqual({ name: 'Aria' });
  });
});

describe('getActiveMap fallback', () => {
  it('returns the active map when the id points at a real map', () => {
    const sm = makeSm({ maps: new Map([['m1', { name: 'A' }]]) });
    sm.activeMapId = 'm1';
    expect(getActiveMap(sm)).toEqual({ name: 'A' });
  });

  it('falls back to the first map when activeMapId is stale (tombstoned)', () => {
    const sm = makeSm({ maps: new Map([['m1', { name: 'A' }], ['m2', { name: 'B' }]]) });
    sm.activeMapId = 'm-tombstoned';
    expect(getActiveMap(sm)?.name).toBe('A');
  });

  it('returns null when no maps exist', () => {
    expect(getActiveMap(makeSm())).toBeNull();
  });
});

describe('isTokenVisibleToPlayer', () => {
  it('GMs see every token', () => {
    const sm = makeSm({ userId: '@gm:m', gms: ['@gm:m'], fog: { mode: FOG_MODES.HIDDEN, revealed: [] } });
    expect(isTokenVisibleToPlayer(sm, { col: 0, row: 0, visible: false })).toBe(true);
  });

  it('players see their own tokens regardless of fog/visible', () => {
    const sm = makeSm({ userId: '@p:m', fog: { mode: FOG_MODES.HIDDEN, revealed: [] } });
    expect(isTokenVisibleToPlayer(sm, { owner_user_id: '@p:m', visible: false, col: 0, row: 0 })).toBe(true);
  });

  it('hides tokens with visible=false from other players', () => {
    const sm = makeSm({ userId: '@p:m', fog: { mode: FOG_MODES.REVEALED, revealed: [] } });
    expect(isTokenVisibleToPlayer(sm, { owner_user_id: '@gm:m', visible: false, col: 0, row: 0 })).toBe(false);
  });

  it('in HIDDEN fog mode, only revealed cells expose tokens to non-owners', () => {
    const fog = { mode: FOG_MODES.HIDDEN, revealed: ['5,5'] };
    const sm = makeSm({ userId: '@p:m', fog });
    fogSignal.value = new Map([['m', fog]]);
    expect(isTokenVisibleToPlayer(sm, { owner_user_id: '@gm:m', map_id: 'm', col: 5, row: 5, size: 1 })).toBe(true);
    expect(isTokenVisibleToPlayer(sm, { owner_user_id: '@gm:m', map_id: 'm', col: 0, row: 0, size: 1 })).toBe(false);
    fogSignal.value = new Map();
  });

  it('a multi-cell token is visible if any of its cells is revealed', () => {
    const fog = { mode: FOG_MODES.HIDDEN, revealed: ['6,6'] };
    const sm = makeSm({ userId: '@p:m', fog });
    expect(isTokenVisibleToPlayer(sm, { owner_user_id: '@gm:m', col: 5, row: 5, size: 2 })).toBe(true);
  });
});

describe('currentTurnTokenId', () => {
  const init = (over = {}) => ({
    active: true, current_index: 1, order: [{ token_id: 'a' }, { token_id: 'b' }], ...over,
  });

  it('names the token whose turn it is', () => {
    expect(currentTurnTokenId(init())).toBe('b');
  });

  it('is null when combat is not active', () => {
    expect(currentTurnTokenId(init({ active: false }))).toBeNull();
  });

  it('is null for a missing initiative, an empty order, a bad index or an entry with no token', () => {
    expect(currentTurnTokenId(undefined)).toBeNull();
    expect(currentTurnTokenId(init({ order: [] }))).toBeNull();
    expect(currentTurnTokenId(init({ current_index: 5 }))).toBeNull();
    expect(currentTurnTokenId(init({ current_index: -1 }))).toBeNull();
    expect(currentTurnTokenId(init({ order: [{}, {}] }))).toBeNull();
  });
});

describe('Matrix power-level reads', () => {
  it('getMyPowerLevel returns users[me] when set', () => {
    const sm = makeSm({ userId: '@me:m' });
    sm.powerLevels = { users: { '@me:m': 50 }, users_default: 0 };
    expect(getMyPowerLevel(sm)).toBe(50);
  });

  it('getMyPowerLevel falls back to users_default', () => {
    const sm = makeSm({ userId: '@me:m' });
    sm.powerLevels = { users: { '@gm:m': 50 }, users_default: 10 };
    expect(getMyPowerLevel(sm)).toBe(10);
  });

  it('powerLevelOf returns 0 for a missing user even when users_default is high', () => {
    const pl = { users: { '@gm:m': 100 }, users_default: 100 };
    expect(powerLevelOf(pl, undefined)).toBe(0);
    expect(powerLevelOf(pl, null)).toBe(0);
    expect(powerLevelOf(pl, '@other:m')).toBe(100);
  });

  it('getMyPowerLevel returns 0 when no PL state has arrived', () => {
    const sm = makeSm();
    expect(getMyPowerLevel(sm)).toBe(0);
  });

  it('canSendStateEventType is true when user level >= events[type] threshold', () => {
    const sm = makeSm({ userId: '@gm:m' });
    sm.powerLevels = { users: { '@gm:m': 50 }, events: { [EVENT_TYPES.WALL]: 50 } };
    expect(canSendStateEventType(sm, EVENT_TYPES.WALL)).toBe(true);
  });

  it('canSendStateEventType is false for level-0 user against a 50-required event', () => {
    const sm = makeSm({ userId: '@p:m' });
    sm.powerLevels = { users_default: 0, events: { [EVENT_TYPES.WALL]: 50 } };
    expect(canSendStateEventType(sm, EVENT_TYPES.WALL)).toBe(false);
  });

  it('canSendStateEventType uses state_default, not events_default, for an unlisted type', () => {
    const sm = makeSm({ userId: '@p:m' });
    sm.powerLevels = { users_default: 0, events: {}, events_default: 0, state_default: 50 };
    expect(canSendStateEventType(sm, 'com.vtt.unlisted')).toBe(false);
  });

  it('canSendStateEventType defaults state_default to 50 when it is missing', () => {
    const sm = makeSm({ userId: '@p:m' });
    sm.powerLevels = { users_default: 10, events_default: 5 };
    expect(canSendStateEventType(sm, EVENT_TYPES.TOKEN)).toBe(false);
  });

  it('canSendRoomEventType uses events_default, not state_default, for an unlisted type', () => {
    const sm = makeSm({ userId: '@p:m' });
    sm.powerLevels = { users_default: 0, events: {}, events_default: 0, state_default: 50 };
    expect(canSendRoomEventType(sm, 'com.vtt.unlisted')).toBe(true);
  });

  it('canSendRoomEventType honours events[type] over events_default', () => {
    const sm = makeSm({ userId: '@p:m' });
    sm.powerLevels = { users_default: 0, events: { 'm.reaction': 50 }, events_default: 0 };
    expect(canSendRoomEventType(sm, 'm.reaction')).toBe(false);
  });

  it('both checks permit writes when no PL state has arrived (homeserver remains the gate)', () => {
    const sm = makeSm();
    sm.powerLevels = null;
    expect(canSendStateEventType(sm, EVENT_TYPES.WALL)).toBe(true);
    expect(canSendRoomEventType(sm, EVENT_TYPES.PING)).toBe(true);
  });
});

describe('canSpeakAsToken', () => {
  it('returns false for missing arguments or missing tokens', () => {
    const sm = makeSm({ tokens: new Map([['t1', { id: 't1' }]]) });
    expect(canSpeakAsToken(null, '@alice:hs', 't1')).toBe(false);
    expect(canSpeakAsToken(sm, null, 't1')).toBe(false);
    expect(canSpeakAsToken(sm, '@alice:hs', null)).toBe(false);
    expect(canSpeakAsToken(sm, '@alice:hs', 'unknown')).toBe(false);
  });

  it('allows a sender at GM power level', () => {
    const sm = makeSm({ tokens: new Map([['t1', { id: 't1' }]]) });
    sm.powerLevels = { users: { '@gm:hs': 50 }, users_default: 0 };
    expect(canSpeakAsToken(sm, '@gm:hs', 't1')).toBe(true);
  });

  it('on a GM client, a player sender who does not own the token is refused', () => {
    const sm = makeSm({
      userId: '@gm:hs',
      tokens: new Map([['t1', { id: 't1', owner_user_id: '@bob:hs' }]]),
    });
    sm.isGM = () => true;
    sm.powerLevels = { users: { '@gm:hs': 100 }, users_default: 0 };
    expect(canSpeakAsToken(sm, '@alice:hs', 't1')).toBe(false);
    expect(canSpeakAsToken(sm, '@bob:hs', 't1')).toBe(true);
    expect(canSpeakAsToken(sm, '@gm:hs', 't1')).toBe(true);
  });

  it('allows token owner or controlled_by user', () => {
    const sm = makeSm({
      tokens: new Map([
        ['t1', { id: 't1', owner_user_id: '@alice:hs' }],
        ['t2', { id: 't2', controlled_by: '@bob:hs' }],
      ]),
    });
    sm.powerLevels = { users_default: 0 };
    expect(canSpeakAsToken(sm, '@alice:hs', 't1')).toBe(true);
    expect(canSpeakAsToken(sm, '@bob:hs', 't2')).toBe(true);
    expect(canSpeakAsToken(sm, '@eve:hs', 't1')).toBe(false);
  });

  it('allows user who claimed or owns the linked character sheet', () => {
    const sm = makeSm({
      tokens: new Map([
        ['t1', { id: 't1', sheet_id: 'c1' }],
        ['t2', { id: 't2', character_id: 'c2' }],
      ]),
    });
    sm.characters = new Map([
      ['c1', { claimed_by_user_id: '@alice:hs' }],
      ['c2', { player_user_id: '@bob:hs' }],
    ]);
    sm.powerLevels = { users_default: 0 };
    expect(canSpeakAsToken(sm, '@alice:hs', 't1')).toBe(true);
    expect(canSpeakAsToken(sm, '@bob:hs', 't2')).toBe(true);
    expect(canSpeakAsToken(sm, '@eve:hs', 't1')).toBe(false);
    expect(canSpeakAsToken(sm, '@eve:hs', 't2')).toBe(false);
  });
});

describe('userOwnsToken', () => {
  it('counts owner, controller and character claimant but never GM status', () => {
    const sm = makeSm({
      tokens: new Map([
        ['t1', { id: 't1', owner_user_id: '@alice:hs' }],
        ['t2', { id: 't2', controlled_by: '@bob:hs' }],
        ['t3', { id: 't3', sheet_id: 'c1' }],
      ]),
    });
    sm.characters = new Map([['c1', { claimed_by_user_id: '@cy:hs' }]]);
    sm.isGM = () => true;
    sm.powerLevels = { users: { '@gm:hs': 100 }, users_default: 0 };
    expect(userOwnsToken(sm, '@alice:hs', 't1')).toBe(true);
    expect(userOwnsToken(sm, '@bob:hs', 't2')).toBe(true);
    expect(userOwnsToken(sm, '@cy:hs', 't3')).toBe(true);
    expect(userOwnsToken(sm, '@gm:hs', 't1')).toBe(false);
    expect(userOwnsToken(sm, '@eve:hs', 't1')).toBe(false);
    expect(userOwnsToken(sm, '@alice:hs', 'missing')).toBe(false);
    expect(userOwnsToken(sm, null, 't1')).toBe(false);
  });
});
