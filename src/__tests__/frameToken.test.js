/** On a phone the map goes close to whoever has the turn, until the user moves it. */
import { describe, it, expect, afterEach } from 'vitest';
import { frameView } from '../map/frame-token.js';
import { activeMapIdSignal, mapsSignal } from '../state/signals.js';

const MAP = { id: 'm-1', width_cells: 40, height_cells: 40, cell_px: 50 };

function renderer(framed, token = { map_id: 'm-1', x: 500, y: 500 }) {
  activeMapIdSignal.value = 'm-1';
  mapsSignal.value = new Map([['m-1', MAP]]);
  return /** @type {any} */ ({
    _framedToken: framed, zoom: 1, panX: 0, panY: 0, render() {}, stage: {}, view: { x: 0, y: 0, width: 400, height: 300 },
    state: { map: MAP, tokens: new Map([['t-1', token]]) },
  });
}
afterEach(() => { activeMapIdSignal.value = null; mapsSignal.value = new Map(); });

describe('frameView', () => {
  it('puts the token in the middle, eight cells wide', () => {
    const mr = renderer('t-1');
    frameView(mr);
    expect(mr.zoom).toBe(1);
    expect([mr.panX, mr.panY]).toEqual([-300, -350]);
  });

  it('shows the whole map without a token, or with one on another map', () => {
    for (const mr of [renderer(null), renderer('t-1', { map_id: 'm-2', x: 500, y: 500 })]) {
      frameView(mr);
      expect(mr.zoom).toBeCloseTo((300 / 2000) * 0.95);
    }
  });

  it('never moves away from a small map that fits closer', () => {
    const mr = renderer('t-1');
    mapsSignal.value = new Map([['m-1', { ...MAP, width_cells: 4, height_cells: 3 }]]);
    frameView(mr);
    expect(mr.zoom).toBeCloseTo(1.9);
  });
});
