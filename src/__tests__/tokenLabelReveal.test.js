/** A token that comes out of the fog gets its name above it, also when nothing else on the map changed. */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import Konva from 'konva';
import { activeMapIdSignal, tokensSignal } from '../state/signals.js';
import { createTokensLayer } from '../map/layers/tokens.js';

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = /** @type {any} */ (function getContext() {
    return new Proxy({ canvas: this, measureText: () => ({ width: 40 }), getImageData: () => ({ data: new Uint8ClampedArray(4) }) }, {
      get: (t, p) => (p in t ? t[p] : () => undefined),
      set: (t, p, v) => { t[p] = v; return true; },
    });
  });
});

afterEach(() => { tokensSignal.value = new Map(); activeMapIdSignal.value = null; });

describe('name of a token that leaves the fog', () => {
  it('is placed above the token', () => {
    let seen = false;
    const mr = {
      zoom: 1, _tokenImages: new Map(), _colors: {},
      state: {
        isGM: () => false, isTokenVisibleToPlayer: () => seen,
        map: { cell_px: 40, width_cells: 10, height_cells: 10 }, fog: { revealed: [] }, tokens: new Map(),
        settings: {}, initiative: { active: false, order: [], current_index: 0 }, widgetManager: { userId: '@me:x' },
      },
    };
    activeMapIdSignal.value = 'map-a';
    tokensSignal.value = new Map([['t', { id: 't', map_id: 'map-a', col: 2, row: 2, name: 'Orc' }]]);
    const stage = new Konva.Stage({ container: document.createElement('div'), width: 400, height: 300 });
    const { groups, sync, dispose } = createTokensLayer(stage, mr);
    expect(groups.size).toBe(0);
    seen = true;
    sync();
    const name = /** @type {any} */ (groups.get('t').findOne('.name'));
    expect(name.y()).toBeLessThan(-20);
    dispose();
    stage.destroy();
  });
});

describe('names in a crowd', () => {
  it('hides a name without room until its token is under the pointer or selected', () => {
    const mr = {
      zoom: 1, _tokenImages: new Map(), _colors: {}, selectedToken: null,
      state: {
        isGM: () => true, map: { cell_px: 40, width_cells: 10, height_cells: 10 }, fog: { revealed: [] }, tokens: new Map(),
        settings: {}, initiative: { active: false, order: [], current_index: 0 }, widgetManager: { userId: '@me:x' },
      },
    };
    activeMapIdSignal.value = 'map-a';
    tokensSignal.value = new Map(Array.from({ length: 6 }, (_, i) => [`t${i}`, { id: `t${i}`, map_id: 'map-a', col: 2, row: 2, name: 'Orc' }]));
    const stage = new Konva.Stage({ container: document.createElement('div'), width: 400, height: 300 });
    const { groups, sync, dispose } = createTokensLayer(stage, mr);
    const nameOf = (id) => /** @type {any} */ (groups.get(id).findOne('.name'));
    const last = nameOf('t5');
    expect(last.visible()).toBe(false);
    groups.get('t5').fire('mouseenter');
    expect(last.visible()).toBe(true);
    groups.get('t5').fire('mouseleave');
    expect(last.visible()).toBe(false);
    mr.selectedToken = 't5';
    sync();
    expect(last.visible()).toBe(true);
    dispose();
    stage.destroy();
  });
});
