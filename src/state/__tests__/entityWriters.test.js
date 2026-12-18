/**
 * Direct unit tests for state/writers/entity-writers.js. The TOKEN and
 * CHARACTER writers route through Yjs (post-1.1a); the others (NPC, ITEM,
 * SPELL, HANDOUT, TABLE) still write to Matrix LWW until 1.1b lands.
 */
import { describe, it, expect, vi } from 'vitest';
import { ErrorType } from '../../utils/errorHandling.js';
import {
  updateToken,
  updateTokenPosition,
  updateCharacter,
  deleteCharacter,
  updateNPC,
} from '../writers/entity-writers.js';
import { EVENT_TYPES } from '../../utils/constants.js';

function makeSm({ map = null, walls = new Map() } = {}) {
  return {
    map,
    walls,
    tokens: new Map(),
    characters: new Map(),
    npcs: new Map(),
    items: new Map(),
    spells: new Map(),
    yjs: {
      tokensMap:     { set: vi.fn(), delete: vi.fn() },
      charactersMap: { set: vi.fn(), delete: vi.fn(), get: vi.fn() },
      npcsMap:       { set: vi.fn(), delete: vi.fn() },
      itemsMap:      { set: vi.fn(), delete: vi.fn() },
      spellsMap:     { set: vi.fn(), delete: vi.fn() },
      handoutsMap:   { set: vi.fn(), delete: vi.fn() },
      tablesMap:     { set: vi.fn(), delete: vi.fn() },
      // Sheet writers (characters + NPCs) batch the sheet write and
      // any token portrait propagation inside doc.transact() so the
      // Yjs bridge sees a coherent update. In unit tests the body
      // runs synchronously.
      doc:           { transact: (fn) => fn() },
    },
    sendStateEvent: vi.fn().mockResolvedValue({}),
  };
}

describe('updateToken (Yjs-routed)', () => {
  it('deletes from yjs.tokensMap when token is {}', async () => {
    const sm = makeSm();
    await updateToken(sm, 't1', {});
    expect(sm.yjs.tokensMap.delete).toHaveBeenCalledWith('t1');
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('clamps col/row inside the map bounds before persisting', async () => {
    const sm = makeSm({ map: { width_cells: 10, height_cells: 10, cell_px: 50 } });
    await updateToken(sm, 't1', { col: 99, row: -3, size: 1 });
    const persisted = sm.yjs.tokensMap.set.mock.calls[0][1];
    expect(persisted.col).toBe(9);
    expect(persisted.row).toBe(0);
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('accounts for token size when clamping', async () => {
    const sm = makeSm({ map: { width_cells: 10, height_cells: 10, cell_px: 50 } });
    await updateToken(sm, 't1', { col: 9, row: 9, size: 3 });
    const persisted = sm.yjs.tokensMap.set.mock.calls[0][1];
    expect(persisted.col).toBe(7);
    expect(persisted.row).toBe(7);
  });

  it('rejects deleting a token for non-GM when power levels are present', async () => {
    const sm = makeSm();
    sm.userId = '@player:hs';
    sm.powerLevels = { users_default: 0 };
    await expect(updateToken(sm, 't1', {})).rejects.toThrow('Denied');
    expect(sm.yjs.tokensMap.delete).not.toHaveBeenCalled();
  });

  it('allows deleting a token for GM', async () => {
    const sm = makeSm();
    sm.userId = '@gm:hs';
    sm.powerLevels = { users: { '@gm:hs': 50 }, users_default: 0 };
    await updateToken(sm, 't1', {});
    expect(sm.yjs.tokensMap.delete).toHaveBeenCalledWith('t1');
  });

  it('rejects updating an unowned token for non-GM', async () => {
    const sm = makeSm();
    sm.userId = '@player:hs';
    sm.widgetManager = { userId: '@player:hs' };
    sm.powerLevels = { users_default: 0 };
    sm.tokens.set('t1', { id: 't1', owner_user_id: '@other:hs', col: 1, row: 1 });
    await expect(updateToken(sm, 't1', { col: 2, row: 2 })).rejects.toThrow('Denied');
    expect(sm.yjs.tokensMap.set).not.toHaveBeenCalled();
  });

  it('rejects reassigning owner_user_id or controlled_by for non-GM', async () => {
    const sm = makeSm();
    sm.userId = '@player:hs';
    sm.widgetManager = { userId: '@player:hs' };
    sm.powerLevels = { users_default: 0 };
    sm.tokens.set('t1', { id: 't1', owner_user_id: '@player:hs', controlled_by: '@player:hs', col: 1, row: 1 });
    await expect(updateToken(sm, 't1', { col: 2, row: 2, owner_user_id: '@other:hs' })).rejects.toThrow('Denied');
    await expect(updateToken(sm, 't1', { col: 2, row: 2, controlled_by: '@other:hs' })).rejects.toThrow('Denied');
    expect(sm.yjs.tokensMap.set).not.toHaveBeenCalled();
  });

  it('allows updating token for token owner', async () => {
    const sm = makeSm();
    sm.userId = '@player:hs';
    sm.widgetManager = { userId: '@player:hs' };
    sm.powerLevels = { users_default: 0 };
    sm.tokens.set('t1', { id: 't1', owner_user_id: '@player:hs', col: 1, row: 1 });
    await updateToken(sm, 't1', { col: 2, row: 2 });
    expect(sm.yjs.tokensMap.set).toHaveBeenCalled();
  });
});

describe('updateToken, a token owner off turn', () => {
  const ME = '@player:hs';
  const mine = { id: 't1', owner_user_id: ME, col: 1, row: 1, hp_current: 8, conditions: [] };

  function offTurnSm() {
    const sm = makeSm();
    sm.userId = ME;
    sm.widgetManager = { userId: ME };
    sm.powerLevels = { users_default: 0 };
    sm.settings = { systemConfig: { conditions: [{ key: 'exhaustion', level_field: 'exhaustion_level' }] } };
    sm.initiative = { active: true, current_index: 0, order: [{ id: 'e1', token_id: 'foe' }, { id: 'e2', token_id: 't1' }] };
    sm.tokens.set('t1', mine);
    return sm;
  }

  it('may change conditions, their durations and condition levels', async () => {
    const sm = offTurnSm();
    await updateToken(sm, 't1', {
      ...mine, conditions: ['exhaustion'], condition_durations: { exhaustion: { duration_rounds: 3 } }, exhaustion_level: 2,
    });
    expect(sm.yjs.tokensMap.set.mock.calls[0][1].exhaustion_level).toBe(2);
  });

  it('may not move or change anything else in the same write', async () => {
    const sm = offTurnSm();
    await expect(updateToken(sm, 't1', { ...mine, conditions: ['prone'], col: 4 })).rejects.toThrow('Denied');
    await expect(updateToken(sm, 't1', { ...mine, conditions: ['prone'], hp_current: 9 })).rejects.toThrow('Denied');
    await expect(updateToken(sm, 't1', { ...mine, name: 'X' })).rejects.toThrow('Denied');
    expect(sm.yjs.tokensMap.set).not.toHaveBeenCalled();
  });

  it('may not change conditions on a token they do not own', async () => {
    const sm = offTurnSm();
    sm.tokens.set('t1', { ...mine, owner_user_id: '@other:hs' });
    await expect(updateToken(sm, 't1', { ...mine, owner_user_id: '@other:hs', conditions: ['prone'] })).rejects.toThrow('Denied');
  });
});

describe('updateTokenPosition (Yjs-routed)', () => {
  function smWithToken(token = {}, opts = {}) {
    const sm = makeSm({
      map: { width_cells: 10, height_cells: 10, cell_px: 50 },
      ...opts,
    });
    sm.tokens.set('t1', { col: 0, row: 0, size: 1, ...token });
    return sm;
  }

  it('throws when canMoveToken denies the move', async () => {
    const sm = smWithToken({}, {});
    sm.widgetManager = { canEditRoomState: () => false, userId: '@x:m' };
    sm.settings = { gm_user_ids: ['@gm:m'] };
    await expect(updateTokenPosition(sm, 't1', 5, 5)).rejects.toThrow('Denied');
  });

  it('throws when the move would cross a solid wall', async () => {
    const walls = new Map([['w1', {
      p1: { x: 100, y: 0 }, p2: { x: 100, y: 500 }, blocks_movement: true,
    }]]);
    const sm = smWithToken({ col: 0, row: 0 }, { walls });
    sm.widgetManager = { canEditRoomState: () => true, userId: '@gm:m' };
    sm.powerLevels = { users: { '@gm:m': 50 } };
    await expect(updateTokenPosition(sm, 't1', 5, 0)).rejects.toMatchObject({ type: ErrorType.WALL_BLOCKED });
  });

  it('writes through yjs.tokensMap when the move is allowed', async () => {
    const walls = new Map([['w1', {
      p1: { x: 100, y: 0 }, p2: { x: 100, y: 500 }, blocks_movement: false,
    }]]);
    const sm = smWithToken({ col: 0, row: 0 }, { walls });
    sm.widgetManager = { canEditRoomState: () => true, userId: '@gm:m' };
    sm.powerLevels = { users: { '@gm:m': 50 } };
    await expect(updateTokenPosition(sm, 't1', 5, 0)).resolves.toBeUndefined();
    expect(sm.yjs.tokensMap.set).toHaveBeenCalled();
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });
});

describe('updateTokenPosition clamps to the map', () => {
  it('a size-2 token pushed past the right and top edges lands at (width - 2, 0)', async () => {
    const sm = makeSm({ map: { width_cells: 10, height_cells: 10, cell_px: 50 } });
    sm.tokens.set('t1', { col: 4, row: 4, size: 2 });
    sm.widgetManager = { canEditRoomState: () => true, userId: '@gm:m' };
    sm.powerLevels = { users: { '@gm:m': 50 } };

    await updateTokenPosition(sm, 't1', 10, -3);

    const [, written] = sm.yjs.tokensMap.set.mock.calls[0];
    expect(written).toMatchObject({ col: 8, row: 0 });
  });
});

describe('character writes by a player', () => {
  function playerSm() {
    const sm = makeSm();
    sm.widgetManager = { userId: '@player:m' };
    sm.powerLevels = { users: { '@gm:m': 100 }, users_default: 0 };
    return sm;
  }

  it('rejects creating a character owned by another player', async () => {
    const sm = playerSm();
    await expect(updateCharacter(sm, 'c1', { name: 'Stolen', player_user_id: '@other:m' }))
      .rejects.toMatchObject({ type: ErrorType.PERMISSION });
    expect(sm.yjs.charactersMap.set).not.toHaveBeenCalled();
  });

  it('allows creating a character owned by the player', async () => {
    const sm = playerSm();
    await updateCharacter(sm, 'c1', { name: 'Mine', player_user_id: '@player:m' });
    expect(sm.yjs.charactersMap.set).toHaveBeenCalledWith('c1', { name: 'Mine', player_user_id: '@player:m' });
  });

  it('rejects deleting a character that does not exist', async () => {
    const sm = playerSm();
    await expect(deleteCharacter(sm, 'ghost')).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    expect(sm.yjs.charactersMap.delete).not.toHaveBeenCalled();
  });
});

describe('per-collection upsert/remove factory', () => {
  it('updateCharacter routes through yjs.charactersMap (Yjs-migrated type)', async () => {
    const sm = makeSm();
    await updateCharacter(sm, 'c1', { name: 'Aria' });
    expect(sm.yjs.charactersMap.set).toHaveBeenCalledWith('c1', { name: 'Aria' });
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('deleteCharacter routes through yjs.charactersMap', async () => {
    const sm = makeSm();
    sm.widgetManager = { userId: '@gm:m' };
    sm.powerLevels = { users: { '@gm:m': 50 } };
    await deleteCharacter(sm, 'c1');
    expect(sm.yjs.charactersMap.delete).toHaveBeenCalledWith('c1');
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });

  it('updateNPC routes through yjs.npcsMap', async () => {
    const sm = makeSm();
    sm.widgetManager = { userId: '@gm:m' };
    sm.powerLevels = { users: { '@gm:m': 50 } };
    await updateNPC(sm, 'n1', { name: 'Goblin' });
    expect(sm.yjs.npcsMap.set).toHaveBeenCalledWith('n1', { name: 'Goblin' });
    expect(sm.sendStateEvent).not.toHaveBeenCalled();
  });
});

describe('writers do not mutate the live mirror objects', () => {
  it('updateTokenPosition leaves the stored token untouched and writes a new object', async () => {
    const sm = makeSm({ map: { width_cells: 10, height_cells: 10, cell_px: 50 } });
    const stored = { col: 0, row: 0, size: 1 };
    sm.tokens.set('t1', stored);
    sm.widgetManager = { canEditRoomState: () => true, userId: '@gm:m' };
    sm.powerLevels = { users: { '@gm:m': 50 } };

    await updateTokenPosition(sm, 't1', 3, 4);

    expect(stored.col).toBe(0);
    expect(stored.row).toBe(0);
    const [, written] = sm.yjs.tokensMap.set.mock.calls[0];
    expect(written).not.toBe(stored);
    expect(written).toMatchObject({ col: 3, row: 4 });
  });
});
