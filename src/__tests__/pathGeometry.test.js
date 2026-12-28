import { describe, it, expect } from 'vitest';
import { besideSegment, pathSegment, pathLabel, visiblePaths, pathAt } from '../map/path-geometry.js';
import { pinVisible } from '../map/view-as-player.js';

const pins = new Map([
  ['p1', { id: 'p1', map_id: 'a', col: 0, row: 0, label: 'Inn' }],
  ['p2', { id: 'p2', map_id: 'a', col: 3, row: 1, label: 'Bridge' }],
  ['p3', { id: 'p3', map_id: 'a', col: 5, row: 5, label: 'Lair', gm_only: true }],
  ['p4', { id: 'p4', map_id: 'b', col: 0, row: 0, label: 'Elsewhere' }],
]);
const path = (id, from, to, over = {}) => [id, { id, map_id: 'a', from_pin_id: from, to_pin_id: to, gm_only: false, ...over }];

describe('pinVisible', () => {
  it('shows every pin to a GM and only non GM-only pins to a player', () => {
    expect(pinVisible({ gm_only: true }, true)).toBe(true);
    expect(pinVisible({ gm_only: true }, false)).toBe(false);
    expect(pinVisible({}, false)).toBe(true);
  });
});

describe('pathSegment', () => {
  it('runs between the two cell centres', () => {
    const seg = pathSegment(path('x', 'p1', 'p2')[1], pins, 40);
    expect(seg).toMatchObject({ x1: 20, y1: 20, x2: 140, y2: 60, mx: 80, my: 40 });
  });

  it('is null when an end pin is gone', () => {
    expect(pathSegment(path('x', 'p1', 'nope')[1], pins, 40)).toBeNull();
  });
});

describe('pathLabel', () => {
  it('joins label and cost, and tolerates either alone', () => {
    expect(pathLabel({ label: 'Road', cost: '2 days' })).toBe('Road (2 days)');
    expect(pathLabel({ label: 'Road' })).toBe('Road');
    expect(pathLabel({ cost: '2 days' })).toBe('2 days');
    expect(pathLabel({})).toBe('');
  });
});

describe('visiblePaths', () => {
  const paths = new Map([
    path('open', 'p1', 'p2'),
    path('hidden-path', 'p1', 'p2', { gm_only: true }),
    path('hidden-end', 'p2', 'p3'),
    path('other-map', 'p1', 'p4', { map_id: 'b' }),
    path('dangling', 'p1', 'gone'),
  ]);

  it('gives a GM every path on the map whose pins exist', () => {
    const ids = visiblePaths(paths, pins, { gm: true, mapId: 'a' }).map(([id]) => id);
    expect(ids).toEqual(['open', 'hidden-path', 'hidden-end']);
  });

  it('gives a player only shown paths with both end pins shown', () => {
    const ids = visiblePaths(paths, pins, { gm: false, mapId: 'a' }).map(([id]) => id);
    expect(ids).toEqual(['open']);
  });
});

describe('pathAt', () => {
  const paths = new Map([path('open', 'p1', 'p2')]);

  it('finds a path near the line and not far from it', () => {
    expect(pathAt({ paths, pins, mapId: 'a', cellPx: 40, x: 80, y: 40 })?.id).toBe('open');
    expect(pathAt({ paths, pins, mapId: 'a', cellPx: 40, x: 80, y: 90 })).toBeNull();
  });

  it('ignores paths on another map', () => {
    expect(pathAt({ paths, pins, mapId: 'b', cellPx: 40, x: 80, y: 40 })).toBeNull();
  });
});

describe('besideSegment', () => {
  const seg = (x1, y1, x2, y2) => ({ x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 });

  it('puts a name above a level line, whichever way it was drawn', () => {
    expect(besideSegment(seg(0, 50, 100, 50), 40, 12, 4)).toEqual({ x: 50, y: 40 });
    expect(besideSegment(seg(100, 50, 0, 50), 40, 12, 4)).toEqual({ x: 50, y: 40 });
  });

  it('puts a name clear to the side of an upright line', () => {
    const at = besideSegment(seg(50, 0, 50, 100), 40, 12, 4);
    expect(Math.abs(at.x - 50)).toBe(24);
    expect(at.y).toBe(50);
  });
});
