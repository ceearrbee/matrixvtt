import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { recordAsset, MAX_ASSET_NAME_LENGTH } from '../state/writers/asset-writers.js';

describe('Asset Library MXC Grammar and Name Bounds', () => {
  it('recordAsset rejects path-traversal or malformed MXC URLs', async () => {
    const doc = new Y.Doc();
    const assetsMap = doc.getMap('assets');
    const sm = {
      assets: new Map(),
      widgetManager: { userId: '@u:hs' },
      yjs: { assetsMap },
    };

    expect(await recordAsset(sm, { mxc: 'mxc://evil/../../traversal' })).toBeNull();
    expect(await recordAsset(sm, { mxc: 'not-an-mxc' })).toBeNull();
    expect(await recordAsset(sm, { mxc: 'mxc://bad:server:port/abc' })).toBeNull();
  });

  it('recordAsset truncates oversized asset names and normalizes dimensions', async () => {
    const doc = new Y.Doc();
    const assetsMap = doc.getMap('assets');
    const assetsSignalMap = new Map();
    const sm = {
      assets: assetsSignalMap,
      widgetManager: { userId: '@u:hs' },
      yjs: { assetsMap },
    };

    const oversizedName = 'X'.repeat(MAX_ASSET_NAME_LENGTH + 50);
    const id = await recordAsset(sm, {
      mxc: 'mxc://matrix.org/validMediaId123',
      name: oversizedName,
      width: '1920',
      height: 'NaN',
    });

    expect(id).toBeTruthy();
    const saved = assetsMap.get(id);
    expect(saved.name.length).toBe(MAX_ASSET_NAME_LENGTH);
    expect(saved.name).toBe('X'.repeat(MAX_ASSET_NAME_LENGTH));
    expect(saved.width).toBe(1920);
    expect(saved.height).toBeNull();
  });
});
