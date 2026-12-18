/**
 * "View as player": a GM-only, client-side look at the map the way a
 * player sees it. Nothing is written to the room.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import Konva from 'konva';
import { viewAsPlayerSignal, tablePhaseSignal } from '../state/ui-signals.js';
import { UI_MODES } from '../utils/constants.js';
import {
  mapsSignal, activeMapIdSignal, pinsSignal, wallsSignal, tokensSignal, fogSignal,
} from '../state/signals.js';
import { drawsGmView, tokenHitSkip } from '../map/view-as-player.js';
import { isTokenVisibleToPlayer } from '../state/reader.js';
import { tokenAt } from '../map/hit-test.js';
import { paintFog, paintVision } from '../map/layers/fog.js';
import { createMapBgLayer } from '../map/layers/map-bg.js';
import { createPinsLayer } from '../map/layers/pins.js';
import { createWallsLayer } from '../map/layers/walls.js';
import { createTokensLayer } from '../map/layers/tokens.js';
import { MapRenderer } from '../map-renderer.js';
import { FOG_MODES } from '../utils/ui-constants.js';

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2d = () => new Proxy({
    canvas: null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}),
  }, {
    get(t, p) { return p in t ? t[p] : () => undefined; },
    set(t, p, v) { t[p] = v; return true; },
  });
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k) {
    if (k === '2d') { const c = make2d(); c.canvas = this; return c; }
    return orig ? orig.call(this, k) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

beforeEach(() => {
  viewAsPlayerSignal.value = false;
  tablePhaseSignal.value = UI_MODES.COMBAT;
});
afterEach(() => { viewAsPlayerSignal.value = false; });

const gm = { state: { isGM: () => true } };
const player = { state: { isGM: () => false } };

describe('drawsGmView', () => {
  it('is true for a GM who has not switched views', () => {
    expect(drawsGmView(gm)).toBe(true);
  });

  it('is false for a GM looking as a player', () => {
    viewAsPlayerSignal.value = true;
    expect(drawsGmView(gm)).toBe(false);
  });

  it('is false for a player either way', () => {
    expect(drawsGmView(player)).toBe(false);
  });

  it('cannot give a player the GM view by flipping the signal', () => {
    viewAsPlayerSignal.value = false;
    expect(drawsGmView(player)).toBe(false);
  });
});

describe('fog in the player view', () => {
  const mrFor = (isGM, extra = {}) => ({
    state: {
      map: { width_cells: 4, height_cells: 4, cell_px: 40 },
      fog: { mode: FOG_MODES.HIDDEN, revealed: [] },
      isGM: () => isGM,
      ...extra,
    },
  });

  function fogFill(mr) {
    const ctx = { fillStyle: '', beginPath() {}, rect() {}, fill() {} };
    paintFog(ctx, mr);
    return ctx.fillStyle;
  }

  it('is see-through for a GM in the GM view', () => {
    expect(fogFill(mrFor(true))).toBe('rgba(0, 0, 0, 0.45)');
  });

  it('is fully opaque once the GM looks as a player', () => {
    viewAsPlayerSignal.value = true;
    expect(fogFill(mrFor(true))).toBe('rgba(0, 0, 0, 1)');
  });

  it('puts the darkness mask over a GM looking as a player, from the tokens a player would see through', () => {
    const tokens = new Map([['t', { id: 't', map_id: 'm1', col: 1, row: 1, vision_radius: 30 }]]);
    const fillRect = vi.fn();
    const ctx = {
      fillRect, save() {}, restore() {}, beginPath() {}, moveTo() {}, arc() {}, clip() {}, rect() {}, fill() {}, lineTo() {}, closePath() {},
    };
    const mr = mrFor(true, {
      activeMapId: 'm1', tokens, walls: new Map(), lights: new Map(),
      settings: {}, widgetManager: { userId: '@gm:m' },
    });
    paintVision(ctx, mr);
    expect(fillRect).not.toHaveBeenCalled();
    viewAsPlayerSignal.value = true;
    paintVision(ctx, mr);
    expect(fillRect).toHaveBeenCalled();
  });
});

describe('GM-only image layers in the player view', () => {
  let stage;
  let api;

  beforeEach(() => {
    mapsSignal.value = new Map();
    activeMapIdSignal.value = null;
    const container = document.createElement('div');
    document.body.appendChild(container);
    stage = new Konva.Stage({ container, width: 400, height: 300 });
    api = createMapBgLayer(stage, {
      zoom: 1, _tokenImages: new Map(), _colors: {},
      state: { isGM: () => true, map: null, widgetManager: { _client: { homeserver: 'https://hs' } } },
    });
    mapsSignal.value = new Map([['m1', {
      id: 'm1', width_cells: 4, height_cells: 4, cell_px: 40,
      layers: [
        { id: 'a', image_url: 'https://x/a.png', visible: true, opacity: 1 },
        { id: 'b', image_url: 'https://x/b.png', visible: true, opacity: 1, gm_only: true },
      ],
    }]]);
    activeMapIdSignal.value = 'm1';
  });

  afterEach(() => {
    api.dispose();
    stage.destroy();
    stage.container()?.remove();
    mapsSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  it('draws the GM-only layer for the GM', () => {
    expect(api.layer.find('Image').length).toBe(2);
  });

  it('drops the GM-only layer once the GM looks as a player', () => {
    viewAsPlayerSignal.value = true;
    api.sync();
    expect(api.layer.find('Image').length).toBe(1);
  });
});

describe('the renderer follows the view', () => {
  it('repaints when the GM flips the view', async () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    host.getBoundingClientRect = () => ({ width: 800, height: 600, left: 0, top: 0 });
    document.body.appendChild(host);
    const mr = new MapRenderer(host, { tokens: new Map(), isGM: () => true });
    const render = vi.spyOn(mr, 'render');
    viewAsPlayerSignal.value = true;
    await vi.runAllTimersAsync();
    expect(render).toHaveBeenCalled();
    mr.destroy();
    vi.useRealTimers();
  });
});

describe('GM-only marks in the player view', () => {
  let stage;
  let container;
  const disposers = [];

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    stage = new Konva.Stage({ container, width: 400, height: 300 });
    activeMapIdSignal.value = 'map-a';
  });

  afterEach(() => {
    while (disposers.length) disposers.pop()();
    stage.destroy();
    container.remove();
    pinsSignal.value = new Map();
    wallsSignal.value = new Map();
    tokensSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  const gmState = (extra = {}) => ({
    isGM() { return true; },
    isTokenVisibleToPlayer: () => true,
    map: { cell_px: 40, width_cells: 10, height_cells: 10 },
    fog: { mode: 'hidden', revealed: [] },
    widgetManager: { userId: '@gm:m' },
    ...extra,
  });

  it('hides a GM-only pin from the GM looking as a player', () => {
    pinsSignal.value = new Map([
      ['p1', { id: 'p1', map_id: 'map-a', col: 1, row: 1, label: 'Plain' }],
      ['p2', { id: 'p2', map_id: 'map-a', col: 2, row: 2, label: 'Secret', gm_only: true }],
    ]);
    const api = createPinsLayer(stage, { zoom: 1, state: gmState({ pins: pinsSignal.value }) });
    disposers.push(api.dispose);
    expect(api.groups.size).toBe(2);
    viewAsPlayerSignal.value = true;
    api.sync();
    expect([...api.groups.keys()]).toEqual(['p1']);
  });

  it('hides walls from the GM looking as a player, as players never see them', () => {
    wallsSignal.value = new Map([['w1', { id: 'w1', map_id: 'map-a', p1: { x: 0, y: 0 }, p2: { x: 40, y: 0 } }]]);
    const mr = { zoom: 1, activeTool: 'pointer', drawing: { isActive: false }, state: gmState() };
    const api = createWallsLayer(stage, mr);
    disposers.push(api.dispose);
    expect(api.lines.size).toBe(1);
    viewAsPlayerSignal.value = true;
    api.sync();
    expect(api.lines.size).toBe(0);
  });

  it('hides a token the GM has hidden, and GM-layer tokens, from the GM looking as a player', () => {
    const tokens = new Map([
      ['a', { id: 'a', map_id: 'map-a', col: 1, row: 1, size: 1, name: 'Seen' }],
      ['b', { id: 'b', map_id: 'map-a', col: 2, row: 1, size: 1, name: 'Hidden', visible: false }],
      ['c', { id: 'c', map_id: 'map-a', col: 3, row: 1, size: 1, name: 'Prep', layer: 'gm' }],
    ]);
    tokensSignal.value = tokens;
    const mr = { stage, zoom: 1, panX: 0, panY: 0, selectedToken: null, _colors: {}, state: gmState({ tokens }) };
    const api = createTokensLayer(stage, mr);
    disposers.push(api.dispose);
    expect(api.groups.size).toBe(3);
    viewAsPlayerSignal.value = true;
    api.sync();
    expect([...api.groups.keys()]).toEqual(['a']);
  });
});

describe('token HP and hit tests in the player view', () => {
  let stage;
  let container;
  let api;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    stage = new Konva.Stage({ container, width: 400, height: 300 });
    activeMapIdSignal.value = 'map-a';
  });

  afterEach(() => {
    api?.dispose();
    stage.destroy();
    container.remove();
    tokensSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  const gmState = (tokens) => ({
    isGM() { return true; },
    isTokenVisibleToPlayer: () => true,
    map: { cell_px: 40, width_cells: 10, height_cells: 10 },
    fog: { mode: 'hidden', revealed: [] },
    widgetManager: { userId: '@gm:m' },
    settings: {}, tokens,
  });

  it('hides the HP bar of an NPC whose HP players cannot see, once the GM looks as a player', () => {
    const tokens = new Map([['n', { id: 'n', map_id: 'map-a', col: 1, row: 1, size: 1, name: 'Ogre', type: 'npc', hp_current: 5, hp_max: 10 }]]);
    tokensSignal.value = tokens;
    const mr = { stage, zoom: 1, panX: 0, panY: 0, selectedToken: null, _colors: {}, state: gmState(tokens) };
    api = createTokensLayer(stage, mr);
    const bar = () => api.groups.get('n').findOne('.hpFg') ?? api.groups.get('n').getChildren().find((c) => c.name?.() === 'hpFg');
    expect(bar().visible()).toBe(true);
    viewAsPlayerSignal.value = true;
    api.sync();
    expect(bar().visible()).toBe(false);
  });

  it('skips a hidden token when the GM clicks as a player, so it cannot be picked', () => {
    const tokens = new Map([
      ['a', { id: 'a', col: 1, row: 1, size: 1, visible: false }],
      ['b', { id: 'b', col: 1, row: 1, size: 1 }],
    ]);
    const base = { tokens, map: { cell_px: 40 }, gridType: 'square', x: 60, y: 60, getRadius: () => 20 };
    fogSignal.value = new Map([['map-a', { mode: FOG_MODES.REVEALED, revealed: [] }]]);
    expect(tokenAt(base).id).toBe('a');
    const skip = tokenHitSkip({ state: { isGM: () => true } });
    expect(tokenAt({ ...base, skip }).id).toBe('a');
    viewAsPlayerSignal.value = true;
    const skipNow = tokenHitSkip({ state: { isGM: () => true } });
    expect(tokenAt({ ...base, skip: skipNow }).id).toBe('b');
  });
});

describe('tokenHitSkip', () => {
  const ME = '@me:x';
  const TOKENS = {
    mine: { id: 'mine', map_id: 'm1', owner_user_id: ME, col: 7, row: 7 },
    seen: { id: 'seen', map_id: 'm1', col: 1, row: 1 },
    fogged: { id: 'fogged', map_id: 'm1', col: 5, row: 5 },
    off: { id: 'off', map_id: 'm1', col: 1, row: 1, visible: false },
    gmLayer: { id: 'gmLayer', map_id: 'm1', col: 1, row: 1, layer: 'gm' },
    away: { id: 'away', map_id: 'm2', col: 1, row: 1 },
  };
  const skips = (mr) => {
    const skip = tokenHitSkip(mr);
    return Object.fromEntries(Object.entries(TOKENS).map(([id, t]) => [id, skip(t)]));
  };
  const makeMr = (asGM) => {
    const state = {
      isGM: () => asGM, activeMapId: 'm1', powerLevels: asGM ? { users: { [ME]: 100 } } : {},
      widgetManager: { userId: ME }, fog: { mode: 'hidden', revealed: ['1,1'] },
    };
    state.isTokenVisibleToPlayer = (t, set) => isTokenVisibleToPlayer(state, t, set);
    return { state };
  };

  beforeEach(() => {
    fogSignal.value = new Map([['m1', { mode: 'hidden', revealed: ['1,1'] }], ['m2', { mode: 'visible', revealed: [] }]]);
  });
  afterEach(() => { fogSignal.value = new Map(); });

  it('skips what a player cannot see and anything on another map, but not their own token in fog', () => {
    expect(skips(makeMr(false))).toEqual({
      mine: false, seen: false, fogged: true, off: true, gmLayer: true, away: true,
    });
  });

  it('skips only other maps for a GM who looks at the GM view', () => {
    expect(skips(makeMr(true))).toEqual({
      mine: false, seen: false, fogged: false, off: false, gmLayer: false, away: true,
    });
  });

  it('skips fogged tokens too once the GM looks as a player', () => {
    viewAsPlayerSignal.value = true;
    expect(skips(makeMr(true))).toEqual({
      mine: true, seen: false, fogged: true, off: true, gmLayer: true, away: true,
    });
  });
});
