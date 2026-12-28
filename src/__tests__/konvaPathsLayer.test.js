/**
 * Konva paths layer: one line per visible path between two pin centres,
 * rebuilt only when that path or one of its pins changed.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import Konva from 'konva';
import { pinsSignal, pathsSignal, activeMapIdSignal } from '../state/signals.js';
import { createPathsLayer } from '../map/layers/paths.js';

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2dCtx = () => new Proxy({
    canvas: null, fillStyle: '', strokeStyle: '',
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
  }, {
    get(target, prop) { return prop in target ? target[prop] : () => undefined; },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind) {
    if (kind === '2d') { const ctx = make2dCtx(); ctx.canvas = this; return ctx; }
    return orig ? orig.call(this, kind) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

const pin = (id, col, row, over = {}) => [id, { id, map_id: 'map-a', col, row, label: id, ...over }];
const path = (id, from, to, over = {}) => [id, { id, map_id: 'map-a', from_pin_id: from, to_pin_id: to, gm_only: false, ...over }];

function setup(isGM) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const stage = new Konva.Stage({ container, width: 400, height: 300 });
  const mr = { zoom: 1, _colors: {}, state: { isGM: () => isGM, map: { cell_px: 40 } } };
  return { stage, ...createPathsLayer(stage, mr) };
}

describe('createPathsLayer', () => {
  let ctx;
  const mount = (isGM = true) => { ctx = setup(isGM); return ctx; };

  beforeEach(() => {
    activeMapIdSignal.value = 'map-a';
    pinsSignal.value = new Map([pin('p1', 0, 0), pin('p2', 3, 1), pin('p3', 5, 5, { gm_only: true })]);
    pathsSignal.value = new Map();
  });

  afterEach(() => {
    ctx?.dispose();
    ctx?.stage.container().remove();
    ctx?.stage.destroy();
    ctx = null;
    pinsSignal.value = new Map();
    pathsSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  it('draws a line between the two cell centres with its label above the middle', () => {
    const { groups, labels } = mount();
    pathsSignal.value = new Map([path('x', 'p1', 'p2', { label: 'Road', cost: '2 days' })]);
    const group = groups.get('x');
    expect(group.findOne('.line').points()).toEqual([20, 20, 140, 60]);
    const label = labels.get('x');
    expect(label.text()).toBe('Road (2 days)');
    expect(label.y() + label.fontSize()).toBeLessThan(40);
    pathsSignal.value = new Map();
    expect(labels.size).toBe(0);
  });

  it('draws no label for a path without label or cost', () => {
    const { labels } = mount();
    pathsSignal.value = new Map([path('x', 'p1', 'p2')]);
    expect(labels.size).toBe(0);
  });

  it('shows the GM a GM-only path dimmed, and hides it from a player', () => {
    pathsSignal.value = new Map([path('x', 'p1', 'p2', { gm_only: true })]);
    const gm = mount(true);
    expect(gm.groups.get('x').opacity()).toBeLessThan(1);
    gm.dispose();
    gm.stage.destroy();
    const player = mount(false);
    expect(player.groups.size).toBe(0);
  });

  it('hides a path from a player when an end pin is GM-only', () => {
    const { groups } = mount(false);
    pathsSignal.value = new Map([path('x', 'p1', 'p3'), path('y', 'p1', 'p2')]);
    expect([...groups.keys()]).toEqual(['y']);
  });

  it('draws only the open map', () => {
    const { groups } = mount();
    pathsSignal.value = new Map([path('x', 'p1', 'p2')]);
    activeMapIdSignal.value = 'map-b';
    expect(groups.size).toBe(0);
  });

  it('drops the line when the path or its pin goes', () => {
    const { groups } = mount();
    pathsSignal.value = new Map([path('x', 'p1', 'p2')]);
    pinsSignal.value = new Map([pin('p1', 0, 0)]);
    expect(groups.size).toBe(0);
  });

  it('keeps unchanged lines when something else changes', () => {
    const { groups } = mount();
    pathsSignal.value = new Map([path('x', 'p1', 'p2')]);
    const line = groups.get('x').findOne('.line');
    pinsSignal.value = new Map([...pinsSignal.value, pin('p9', 9, 9)]);
    expect(groups.get('x').findOne('.line')).toBe(line);
  });

  it('redraws the line when an end pin moves', () => {
    const { groups } = mount();
    pathsSignal.value = new Map([path('x', 'p1', 'p2')]);
    pinsSignal.value = new Map([...pinsSignal.value, pin('p2', 4, 4)]);
    expect(groups.get('x').findOne('.line').points()).toEqual([20, 20, 180, 180]);
  });
});

describe('layer order', () => {
  it('builds the paths layer before the pins layer so lines sit under pins', () => {
    const src = readFileSync('src/map/setup-layers.js', 'utf8');
    expect(src.indexOf('createPathsLayer(stage')).toBeGreaterThan(-1);
    expect(src.indexOf('createPathsLayer(stage')).toBeLessThan(src.indexOf('createPinsLayer(stage'));
  });
});
