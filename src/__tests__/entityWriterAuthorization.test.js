import { describe, it, expect, vi } from 'vitest';
import * as Y from 'yjs';
import {
  updateToken,
  updateHandout,
  deleteHandout,
  updateTable,
  deleteTable,
  updatePage,
  deletePage,
  setPageThreadRoot,
} from '../state/writers/entity-writers.js';

describe('Token Mutation & Deletion Authorization', () => {
  it('rejects token deletion from non-GM when power levels and userId are present', async () => {
    const sm = {
      userId: '@player:hs',
      powerLevels: { users_default: 0 },
      tokens: new Map([['t1', { id: 't1', owner_user_id: '@player:hs' }]]),
      yjs: { tokensMap: { delete: vi.fn(), set: vi.fn() } },
    };
    await expect(updateToken(sm, 't1', {})).rejects.toThrow('Denied');
    expect(sm.yjs.tokensMap.delete).not.toHaveBeenCalled();
  });

  it('rejects mutating an unowned token for non-GM', async () => {
    const sm = {
      userId: '@player:hs',
      widgetManager: { userId: '@player:hs' },
      powerLevels: { users_default: 0 },
      tokens: new Map([['t2', { id: 't2', owner_user_id: '@other:hs', col: 0, row: 0 }]]),
      yjs: { tokensMap: { delete: vi.fn(), set: vi.fn() } },
    };
    await expect(updateToken(sm, 't2', { col: 1, row: 1 })).rejects.toThrow('Denied');
    expect(sm.yjs.tokensMap.set).not.toHaveBeenCalled();
  });

  it('rejects reassigning owner_user_id or controlled_by for non-GM', async () => {
    const sm = {
      userId: '@player:hs',
      widgetManager: { userId: '@player:hs' },
      powerLevels: { users_default: 0 },
      tokens: new Map([['t1', { id: 't1', owner_user_id: '@player:hs', controlled_by: '@player:hs', col: 0, row: 0 }]]),
      yjs: { tokensMap: { delete: vi.fn(), set: vi.fn() } },
    };
    await expect(updateToken(sm, 't1', { col: 1, row: 1, owner_user_id: '@attacker:hs' })).rejects.toThrow('Denied');
    await expect(updateToken(sm, 't1', { col: 1, row: 1, controlled_by: '@attacker:hs' })).rejects.toThrow('Denied');
    expect(sm.yjs.tokensMap.set).not.toHaveBeenCalled();
  });

  it('allows GM to update and delete any token', async () => {
    const sm = {
      userId: '@gm:hs',
      powerLevels: { users: { '@gm:hs': 50 }, users_default: 0 },
      tokens: new Map([['t1', { id: 't1', owner_user_id: '@player:hs' }]]),
      yjs: { tokensMap: { delete: vi.fn(), set: vi.fn() } },
    };
    await updateToken(sm, 't1', { col: 5, row: 5 });
    expect(sm.yjs.tokensMap.set).toHaveBeenCalled();
    await updateToken(sm, 't1', {});
    expect(sm.yjs.tokensMap.delete).toHaveBeenCalledWith('t1');
  });
});

describe('Handout, Table, and Journal Page Authorization', () => {
  function makeEntitySM({ userId = '@attacker:hs', isGm = false } = {}) {
    const doc = new Y.Doc();
    const handoutsMap = doc.getMap('handouts');
    const tablesMap = doc.getMap('tables');
    const pagesMap = doc.getMap('pages');
    return {
      userId,
      powerLevels: { users_default: 0, users: { '@gm:hs': 100 } },
      isGM: () => isGm,
      handouts: handoutsMap,
      tables: tablesMap,
      pages: pagesMap,
      widgetManager: { userId },
      yjs: {
        doc,
        handoutsMap,
        tablesMap,
        pagesMap,
      },
    };
  }

  it('rejects non-GM updateHandout and deleteHandout', async () => {
    const sm = makeEntitySM({ userId: '@attacker:hs', isGm: false });
    await expect(updateHandout(sm, 'h1', { title: 'Compromised' })).rejects.toThrow(/only GM can modify or delete handouts and tables/);
    await expect(deleteHandout(sm, 'h1')).rejects.toThrow(/only GM can modify or delete handouts and tables/);

    const gmSm = makeEntitySM({ userId: '@gm:hs', isGm: true });
    await updateHandout(gmSm, 'h1', { title: 'Secret Map' });
    expect(gmSm.yjs.handoutsMap.get('h1')).toMatchObject({ title: 'Secret Map' });
    await deleteHandout(gmSm, 'h1');
    expect(gmSm.yjs.handoutsMap.has('h1')).toBe(false);
  });

  it('rejects non-GM updateTable and deleteTable', async () => {
    const sm = makeEntitySM({ userId: '@attacker:hs', isGm: false });
    await expect(updateTable(sm, 'tbl1', { name: 'Rigged Table', entries: [] })).rejects.toThrow(/only GM can modify or delete handouts and tables/);
    await expect(deleteTable(sm, 'tbl1')).rejects.toThrow(/only GM can modify or delete handouts and tables/);

    const gmSm = makeEntitySM({ userId: '@gm:hs', isGm: true });
    await updateTable(gmSm, 'tbl1', { name: 'Loot', entries: [] });
    expect(gmSm.yjs.tablesMap.get('tbl1')).toMatchObject({ name: 'Loot' });
    await deleteTable(gmSm, 'tbl1');
    expect(gmSm.yjs.tablesMap.has('tbl1')).toBe(false);
  });

  it('rejects unauthorized journal page mutations and deletions', async () => {
    const doc = new Y.Doc();
    const pagesMap = doc.getMap('pages');
    pagesMap.set('page-victim', {
      id: 'page-victim',
      title: 'Victim Private Page',
      author: '@victim:hs',
      visibility: 'private',
    });

    const attackerSm = {
      userId: '@attacker:hs',
      powerLevels: { users_default: 0, users: { '@gm:hs': 100 } },
      isGM: () => false,
      pages: pagesMap,
      widgetManager: { userId: '@attacker:hs' },
      yjs: { doc, pagesMap },
    };

    await expect(updatePage(attackerSm, 'page-victim', { title: 'Defaced' })).rejects.toThrow(/cannot modify or delete page/);
    await expect(deletePage(attackerSm, 'page-victim')).rejects.toThrow(/cannot modify or delete page/);
    await expect(deletePage(attackerSm, 'non-existent')).rejects.toThrow(/cannot delete unknown page/);

    const victimSm = {
      userId: '@victim:hs',
      powerLevels: { users_default: 0, users: { '@gm:hs': 100 } },
      isGM: () => false,
      pages: pagesMap,
      widgetManager: { userId: '@victim:hs' },
      yjs: { doc, pagesMap },
    };
    await updatePage(victimSm, 'page-victim', { id: 'page-victim', title: 'Victim Page Updated', author: '@victim:hs', visibility: 'private' });
    expect(pagesMap.get('page-victim').title).toBe('Victim Page Updated');

    await expect(updatePage(victimSm, 'page-victim', { id: 'page-victim', author: '@gm:hs' })).rejects.toThrow(/cannot reassign page author/);

    await expect(setPageThreadRoot(attackerSm, 'page-victim', '$root:1')).rejects.toThrow(/cannot modify private page thread root/);
    await setPageThreadRoot(victimSm, 'page-victim', '$root:1');
    expect(pagesMap.get('page-victim').thread_root_event_id).toBe('$root:1');
  });
});
