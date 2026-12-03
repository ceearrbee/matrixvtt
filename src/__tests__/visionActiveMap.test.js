import { describe, it, expect, vi } from 'vitest';
import { paintVision } from '../map/layers/fog.js';

function makeCtx() {
  const arcs = [];
  return {
    arcs,
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(),
    moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
    fillRect: vi.fn(), clip: vi.fn(),
    arc: vi.fn((...a) => arcs.push(a)),
    fillStyle: '',
    globalCompositeOperation: '',
  };
}

function makeMr({ tokens = [], lights = [] }) {
  return {
    zoom: 1,
    state: {
      activeMapId: 'm1',
      map: { width_cells: 10, height_cells: 10, cell_px: 40 },
      tokens: new Map(tokens.map((t) => [t.id, t])),
      lights: new Map(lights.map((l) => [l.id, l])),
      walls: new Map(),
      isGM: () => false,
      widgetManager: { userId: '@me:x' },
      settings: { systemConfig: { movement: { unitsPerCell: 5 } } },
    },
  };
}

describe('paintVision on the active map', () => {
  it('ignores tokens that sit on another map', () => {
    const ctx = makeCtx();
    const mr = makeMr({
      tokens: [{ id: 't1', map_id: 'm2', col: 2, row: 2, size: 1, vision_radius: 30 }],
    });
    paintVision(ctx, mr);
    expect(ctx.arcs).toHaveLength(0);
  });

  it('ignores lights that sit on another map', () => {
    const ctx = makeCtx();
    const mr = makeMr({
      tokens: [{ id: 't1', map_id: 'm1', col: 2, row: 2, size: 1, vision_radius: 30 }],
      lights: [{ id: 'l1', map_id: 'm2', x: 300, y: 300, radius_px: 80 }],
    });
    paintVision(ctx, mr);
    const lightArcs = ctx.arcs.filter(([x, y]) => x === 300 && y === 300);
    expect(lightArcs).toHaveLength(0);
  });
});
