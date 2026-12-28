import { describe, it, expect } from 'vitest';
import { paintVision } from '../map/layers/fog.js';

// A point-sampling stand-in for a 2D context: it tracks which sample
// points end up painted, honoring fill rules, clips and destination-out.
function samplingCtx(points) {
  const painted = new Map(points.map((p) => [p, null]));
  let subpaths = [];
  let current = null;
  let clips = [];
  const stack = [];
  const ctx = {
    fillStyle: null,
    globalCompositeOperation: 'source-over',
    beginPath() { subpaths = []; current = null; },
    moveTo(x, y) { current = [[x, y]]; subpaths.push(current); },
    lineTo(x, y) { current.push([x, y]); },
    closePath() { current = null; },
    rect(x, y, w, h) {
      subpaths.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
      current = [[x, y]];
      subpaths.push(current);
    },
    fillRect(x, y, w, h) { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill(); },
    arc(cx, cy, r, a0, a1, ccw = false) {
      if (!current) { current = []; subpaths.push(current); }
      const steps = 64;
      const span = ccw ? -(Math.PI * 2) : Math.PI * 2;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (span * i) / steps;
        current.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
    },
    save() { stack.push({ clips: [...clips], gco: ctx.globalCompositeOperation }); },
    restore() { const s = stack.pop(); clips = s.clips; ctx.globalCompositeOperation = s.gco; },
    clip(rule = 'nonzero') { const test = pathTest(subpaths, rule); clips.push(test); },
    fill(rule = 'nonzero') {
      const inPath = pathTest(subpaths, rule);
      for (const p of points) {
        if (!clips.every((c) => c(p)) || !inPath(p)) continue;
        painted.set(p, ctx.globalCompositeOperation === 'destination-out' ? null : ctx.fillStyle);
      }
    },
  };
  return { ctx, painted };
}

function pathTest(subpaths, rule) {
  const polys = subpaths.map((s) => s.map((pt) => [...pt]));
  return ([px, py]) => {
    let winding = 0;
    let crossings = 0;
    for (const poly of polys) {
      for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[(i + 1) % poly.length];
        if ((y1 <= py) !== (y2 <= py)) {
          const x = x1 + ((py - y1) * (x2 - x1)) / (y2 - y1);
          if (x > px) { crossings++; winding += y2 > y1 ? 1 : -1; }
        }
      }
    }
    return rule === 'evenodd' ? crossings % 2 === 1 : winding !== 0;
  };
}

function mrWith({ tokens, walls = [] }) {
  return {
    state: {
      map: { width_cells: 20, height_cells: 20, cell_px: 40 },
      tokens: new Map(tokens.map((t) => [t.id, t])),
      walls: new Map(walls.map((w) => [w.id, w])),
      isGM: () => false,
      widgetManager: { userId: '@me:x' },
      settings: { systemConfig: { movement: { unitsPerCell: 5 } } },
    },
  };
}

const DARK = 'rgba(0, 0, 0, 0.85)';

describe('vision mask geometry', () => {
  const token = { id: 't1', x: 220, y: 220, vision_radius: 10 };
  const wall = { id: 'w1', p1: { x: 260, y: 180 }, p2: { x: 260, y: 260 } };

  it('lights the open circle and keeps everything behind a wall dark, inside or outside the radius', () => {
    const open = [250, 220];
    const behindInside = [290, 220];
    const behindOutside = [380, 220];
    const farAway = [100, 600];
    const { ctx, painted } = samplingCtx([open, behindInside, behindOutside, farAway]);

    paintVision(ctx, mrWith({ tokens: [token], walls: [wall] }));

    expect(painted.get(open)).toBeNull();
    expect(painted.get(behindInside)).toBe(DARK);
    expect(painted.get(behindOutside)).toBe(DARK);
    expect(painted.get(farAway)).toBe(DARK);
  });

  it('keeps the cell of the own token out of the dark, and only that cell', () => {
    const mine = { id: 't2', map_id: 'm1', col: 15, row: 15, owner_user_id: '@me:x' };
    const theirs = { id: 't3', map_id: 'm1', col: 15, row: 10, owner_user_id: '@gm:x' };
    const own = [620, 620];
    const beside = [580, 620];
    const other = [620, 420];
    const { ctx, painted } = samplingCtx([own, beside, other]);
    const mr = mrWith({ tokens: [{ ...token, map_id: 'm1' }, mine, theirs] });
    mr.state.activeMapId = 'm1';

    paintVision(ctx, mr);

    expect(painted.get(own)).toBeNull();
    expect(painted.get(beside)).toBe(DARK);
    expect(painted.get(other)).toBe(DARK);
  });

  it('lights the overlap of two vision circles', () => {
    const overlap = [260, 220];
    const second = { id: 't2', x: 300, y: 220, vision_radius: 10 };
    const { ctx, painted } = samplingCtx([overlap]);

    paintVision(ctx, mrWith({ tokens: [token, second] }));

    expect(painted.get(overlap)).toBeNull();
  });
});
