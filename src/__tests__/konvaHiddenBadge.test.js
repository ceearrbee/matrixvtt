/**
 * The GM sees a small eye-slash on a hidden token and on a GM-only pin,
 * so a ghosted token is not mistaken for a loading glitch. The badge is
 * built with the token group and only toggled afterwards.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { tokensSignal, pinsSignal, activeMapIdSignal } from '../state/signals.js';
import { viewAsPlayerSignal } from '../state/ui-signals.js';
import { shownAt, stepDisc } from '../map/layers/token-disc.js';
import { createTokensLayer } from '../map/layers/tokens.js';
import { createPinsLayer } from '../map/layers/pins.js';
import { MAP_COLORS } from '../utils/ui-constants.js';

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2dCtx = () => {
    const base = {
      canvas: null, fillStyle: '', strokeStyle: '', font: '',
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: () => ({ width: 0 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createPattern: () => ({}),
    };
    return new Proxy(base, {
      get(target, prop) { return prop in target ? target[prop] : () => undefined; },
      set(target, prop, value) { target[prop] = value; return true; },
    });
  };
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind) {
    if (kind === '2d') { const ctx = make2dCtx(); ctx.canvas = this; return ctx; }
    return orig ? orig.call(this, kind) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

function makeStage() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  return new Konva.Stage({ container, width: 400, height: 300 });
}

function makeMr({ zoom = 1 } = {}) {
  return {
    zoom,
    selectedToken: null,
    _tokenImages: new Map(),
    _colors: {},
    state: {
      isGM: () => true,
      map: { cell_px: 40, width_cells: 10, height_cells: 10 },
      fog: { revealed: [] },
      tokens: new Map(),
      pins: new Map(),
      settings: {},
      initiative: { active: false, order: [], current_index: 0 },
      widgetManager: { userId: '@me:x' },
      canMoveToken: () => true,
    },
  };
}

const token = (extra = {}) => ({ id: 't1', map_id: 'map-a', col: 2, row: 3, name: 'Aria', color: '#4a9', ...extra });
const pin = (extra = {}) => ({ id: 'p1', map_id: 'map-a', col: 1, row: 1, label: 'Inn', ...extra });

describe('hidden token badge', () => {
  let stage;
  let groups;
  let badges;
  let layer;
  let dispose;

  function mountTokens(mr) {
    ({ layer, groups, badges, dispose } = createTokensLayer(stage, mr));
  }

  beforeEach(() => {
    tokensSignal.value = new Map();
    activeMapIdSignal.value = 'map-a';
    viewAsPlayerSignal.value = false;
    stage = makeStage();
  });

  afterEach(() => {
    dispose?.();
    stage.destroy();
    stage.container()?.remove();
    tokensSignal.value = new Map();
    activeMapIdSignal.value = null;
    viewAsPlayerSignal.value = false;
  });

  it('shows on a hidden token in the GM view', () => {
    mountTokens(makeMr());
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    expect(badges.get('t1').visible()).toBe(true);
  });

  it('is not built for a token players can see', () => {
    mountTokens(makeMr());
    tokensSignal.value = new Map([['t1', token()]]);
    expect(badges.has('t1')).toBe(false);
  });

  it('draws at full opacity while the token itself is dimmed', () => {
    mountTokens(makeMr());
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    expect(groups.get('t1').getAbsoluteOpacity()).toBeCloseTo(0.4);
    expect(badges.get('t1').getAbsoluteOpacity()).toBe(1);
  });

  it('sits at the token upper left and moves with it', () => {
    mountTokens(makeMr());
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    const badge = badges.get('t1');
    const group = groups.get('t1');
    expect(badge.x()).toBeLessThan(group.x());
    expect(badge.y()).toBeLessThan(group.y());
    const gapX = group.x() - badge.x();
    tokensSignal.value = new Map([['t1', token({ visible: false, col: 6 })]]);
    expect(shownAt(group).x - badge.x()).toBeCloseTo(gapX);
    for (let i = 0; i < 90; i++) stepDisc(group, 16);
    expect(group.x() - badge.x()).toBeCloseTo(gapX);
    expect(badge.x()).toBeGreaterThan(200);
  });

  it('follows the token when the GM hides and shows it, on the same node', () => {
    mountTokens(makeMr());
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    const badge = badges.get('t1');
    const childCount = layer.getChildren().length;

    tokensSignal.value = new Map([['t1', token({ visible: true })]]);
    expect(badge.visible()).toBe(false);
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    expect(badge.visible()).toBe(true);
    expect(badges.get('t1')).toBe(badge);
    expect(layer.getChildren().length).toBe(childCount);
  });

  it('goes when the token goes', () => {
    mountTokens(makeMr());
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    const badge = badges.get('t1');
    tokensSignal.value = new Map();
    expect(badges.has('t1')).toBe(false);
    expect(badge.getLayer()).toBeNull();
  });

  it('keeps its on-screen size when the map zooms', () => {
    const mr = makeMr({ zoom: 1 });
    mountTokens(mr);
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    const badge = badges.get('t1');
    const atOne = badge.scaleX();
    mr.zoom = 2;
    tokensSignal.value = new Map([['t1', token({ visible: false, name: 'Aria2' })]]);
    expect(badge.scaleX()).toBeCloseTo(atOne / 2);
  });

  it('draws in the map ink colours', () => {
    mountTokens(makeMr());
    tokensSignal.value = new Map([['t1', token({ visible: false })]]);
    const badge = badges.get('t1');
    const strokes = badge.getChildren().map((n) => n.stroke()).filter(Boolean);
    expect(strokes.every((s) => s === MAP_COLORS.INK)).toBe(true);
    expect(badge.getChildren()[0].fill()).toBe(MAP_COLORS.OUTLINE);
  });
});

describe('GM-only pin badge', () => {
  let stage;
  let groups;
  let dispose;
  let mr;

  beforeEach(() => {
    pinsSignal.value = new Map();
    activeMapIdSignal.value = 'map-a';
    stage = makeStage();
    mr = makeMr();
    ({ groups, dispose } = createPinsLayer(stage, mr));
  });

  afterEach(() => {
    dispose?.();
    stage.destroy();
    stage.container()?.remove();
    pinsSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  it('marks a GM-only pin for the GM', () => {
    pinsSignal.value = new Map([['p1', pin({ gm_only: true })]]);
    expect(groups.get('p1').findOne('.hiddenBadge')).toBeTruthy();
  });

  it('leaves a public pin plain', () => {
    pinsSignal.value = new Map([['p1', pin()]]);
    expect(groups.get('p1').findOne('.hiddenBadge')).toBeUndefined();
  });

  it('drops the badge when the GM shares the pin', () => {
    pinsSignal.value = new Map([['p1', pin({ gm_only: true })]]);
    pinsSignal.value = new Map([['p1', pin({ gm_only: false })]]);
    expect(groups.get('p1').findOne('.hiddenBadge')).toBeUndefined();
  });

  it('keeps the same badge node when the map zooms, and rescales it', () => {
    pinsSignal.value = new Map([['p1', pin({ gm_only: true })]]);
    const badge = groups.get('p1').findOne('.hiddenBadge');
    const atOne = badge.scaleX();
    const markerBefore = groups.get('p1').findOne('.marker');

    mr.zoom = 2;
    pinsSignal.value = new Map([['p1', pin({ gm_only: true })]]);

    expect(groups.get('p1').findOne('.marker')).not.toBe(markerBefore);
    expect(groups.get('p1').findOne('.hiddenBadge')).toBe(badge);
    expect(badge.scaleX()).toBeCloseTo(atOne / 2);
    expect(groups.get('p1').getChildren().filter((n) => n.name() === 'hiddenBadge')).toHaveLength(1);
  });

  it('draws the badge above the marker', () => {
    pinsSignal.value = new Map([['p1', pin({ gm_only: true, label: 'Vault' })]]);
    pinsSignal.value = new Map([['p1', pin({ gm_only: true, label: 'Vault', col: 4 })]]);
    const kids = groups.get('p1').getChildren();
    expect(kids[kids.length - 1].name()).toBe('hiddenBadge');
  });
});
