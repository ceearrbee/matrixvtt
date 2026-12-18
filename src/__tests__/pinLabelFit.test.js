/**
 * A long GM-only pin label stays inside the map, and the eye-slash badge
 * sits beside the marker instead of under the label.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { pinsSignal, activeMapIdSignal } from '../state/signals.js';
import { createPinsLayer } from '../map/layers/pins.js';
import { placeAllLabels } from '../map/layers/token-labels.js';
import { STARTER_SCENE } from '../content/starter-scene.js';

beforeAll(() => {
  const make2dCtx = () => {
    const base = {
      canvas: null, fillStyle: '', strokeStyle: '', font: '',
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: (text) => ({ width: String(text).length * 6 }),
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
});

const MAP_WIDTH = 12 * 40;

function makeMr(zoom) {
  return {
    zoom,
    _colors: {},
    state: {
      isGM: () => true,
      map: { cell_px: 40, width_cells: 12, height_cells: 9 },
      pins: new Map(),
      settings: {},
    },
  };
}

describe('GM-only pin at the right edge of the map', () => {
  let stage;
  let groups;
  let dispose;
  let mr;

  function place(zoom) {
    mr.zoom = zoom;
    pinsSignal.value = new Map([['p1', {
      id: 'p1', map_id: 'map-a', gm_only: true, ...STARTER_SCENE.pin,
    }]]);
    placeAllLabels(new Map(), groups, mr);
    const group = groups.get('p1');
    return {
      label: group.findOne('.label'),
      marker: group.findOne('.marker'),
      badge: group.findOne('.hiddenBadge'),
    };
  }

  beforeEach(() => {
    pinsSignal.value = new Map();
    activeMapIdSignal.value = 'map-a';
    const container = document.createElement('div');
    document.body.appendChild(container);
    stage = new Konva.Stage({ container, width: 400, height: 300 });
    mr = makeMr(1);
    ({ groups, dispose } = createPinsLayer(stage, mr));
  });

  afterEach(() => {
    dispose?.();
    stage.destroy();
    stage.container()?.remove();
    pinsSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  it.each([0.5, 1, 2])('keeps the label inside the map at zoom %s', (zoom) => {
    const { label } = place(zoom);
    expect(label.x()).toBeGreaterThanOrEqual(0);
    expect(label.x() + label.width()).toBeLessThanOrEqual(MAP_WIDTH);
  });

  it('truncates the label instead of letting it run on', () => {
    const { label } = place(1);
    expect(label.ellipsis()).toBe(true);
    expect(label.width()).toBeLessThan(label.text().length * 6);
  });

  it('puts the badge clear of the marker', () => {
    const { marker, badge } = place(2);
    const badgeRadius = 10 * badge.scaleX();
    const apart = Math.hypot(badge.x() - marker.x(), badge.y() - marker.y());
    expect(apart).toBeGreaterThanOrEqual(marker.radius() + badgeRadius);
  });

  it('puts the label clear of the badge', () => {
    const { label, badge } = place(1);
    const badgeRadius = 10 * badge.scaleX();
    const overlapsX = label.x() < badge.x() + badgeRadius && badge.x() - badgeRadius < label.x() + label.width();
    const overlapsY = label.y() < badge.y() + badgeRadius && badge.y() - badgeRadius < label.y() + label.height();
    expect(overlapsX && overlapsY).toBe(false);
  });
});
