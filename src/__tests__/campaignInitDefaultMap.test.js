import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { StateManager } from '../state/StateManager.js';
import { resolveBackgroundSource } from '../map/background-source.js';
import { builtinTileUrl } from '../utils/builtin-backgrounds.js';
import { nextStepsFor, NEXT_STEP_KEYS } from '../ui/next-steps.js';
import { DEFAULTS } from '../utils/constants.js';
import { createMockWidgetManager } from '../../tests/mocks/widgetManager.mock.js';

vi.mock('../widget/SubscriptionManager.js', () => ({
  SubscriptionManager: class {
    subscribe() {} unsubscribeAll() {} destroy() {}
  },
}));

const manifest = JSON.parse(readFileSync('public/backgrounds/sources.json', 'utf8'));

function makeSubscriptionManager() {
  return {
    subscribe(name, source, fn) {
      const unsub = source.subscribe?.(fn) ?? (() => {});
      return { unsubscribe: unsub };
    },
    destroy() {},
  };
}

function makeSM() {
  return new StateManager(createMockWidgetManager({ isWidgetStub: true }), makeSubscriptionManager());
}

describe('a new campaign starts with a textured map', () => {
  it('seeds one active map painted with the default tile', () => {
    const sm = makeSM();
    sm.initBlankCampaign('Test', 'dnd5e');
    const [id, map] = [...sm.maps.entries()][0];
    expect(sm.maps.size).toBe(1);
    expect(sm.activeMapId).toBe(id);
    expect(map.image_url).toBeNull();
    expect(resolveBackgroundSource(map).fill).toEqual({ kind: 'tile', tile: DEFAULTS.MAP_TILE, scale: 1 });
  });

  it('names a tile that ships in the bundled pack', () => {
    expect(manifest.tiles.map((t) => t.id)).toContain(DEFAULTS.MAP_TILE);
  });

  it('keeps no absolute path in the map, so the site base applies at render', () => {
    const sm = makeSM();
    sm.initBlankCampaign('Test', 'dnd5e');
    const [map] = [...sm.maps.values()];
    expect(JSON.stringify(map)).not.toContain('/');
    expect(builtinTileUrl(map.background.tile, '/matrixvtt/')).toBe('/matrixvtt/backgrounds/tiles/stone-floor.webp');
  });
});

describe('the seeded map is a placeholder for the Add a map step', () => {
  const steps = (maps) => nextStepsFor({
    isGM: true, memberCount: 1, maps, tokens: new Map(), characters: new Map(), initiative: null, myUserId: '@gm:hs',
  });
  const mapStep = (maps) => steps(maps).find((s) => s.key === NEXT_STEP_KEYS.MAP);

  it('leaves Add a map undone on a fresh campaign', () => {
    const sm = makeSM();
    sm.initBlankCampaign('Test', 'dnd5e');
    expect(mapStep(sm.maps).done).toBe(false);
  });

  it('counts the seeded map once it has an uploaded image', () => {
    const sm = makeSM();
    sm.initBlankCampaign('Test', 'dnd5e');
    const [id, map] = [...sm.maps.entries()][0];
    expect(mapStep(new Map([[id, { ...map, image_url: 'mxc://hs/cave' }]])).done).toBe(true);
  });

  it('counts a map the GM painted with a different tile', () => {
    const maps = new Map([['m1', { id: 'm1', image_url: null, background: { kind: 'tile', tile: 'grass', scale: 1 } }]]);
    expect(mapStep(maps).done).toBe(true);
  });
});
