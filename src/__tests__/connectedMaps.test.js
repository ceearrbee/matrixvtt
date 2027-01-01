/** Which maps lie beside the active one, and where: side, gap, doors in line, no overlap. */
import { describe, it, expect } from 'vitest';
import { connectedMaps, copyAt, sidePins } from '../map/connected-maps.js';

const GAP = 1.5;
const size = (w, h) => ({ name: 'm', width_cells: w, height_cells: h, cell_px: 50 });
const maps = new Map([['home', size(20, 10)], ['a', size(8, 6)], ['b', size(12, 30)], ['c', size(30, 8)]]);

/** Each link: [col, row] on home, the other map, [col, row] there. */
const linked = (...links) => new Map(links.flatMap(([[col, row], other, [toCol, toRow]], i) => [
  [`out-${i}`, { map_id: 'home', col, row, target_pin_id: `in-${i}` }],
  [`in-${i}`, { map_id: other, col: toCol, row: toRow }],
]));
const place = (...links) => connectedMaps(linked(...links), maps, 'home', GAP);
const overlap = (a, b) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;

describe('connectedMaps', () => {
  it.each([
    ['left', [0, 5], [7, 2], { x: -8 - GAP, y: 3 }],
    ['right', [19, 5], [0, 2], { x: 20 + GAP, y: 3 }],
    ['top', [10, 0], [3, 5], { x: 7, y: -6 - GAP }],
    ['bottom', [10, 9], [3, 0], { x: 7, y: 10 + GAP }],
  ])('lays a map on the %s side, with the doors in line', (side, from, to, at) => {
    expect(place([from, 'a', to])).toMatchObject([{ mapId: 'a', side, ...at, w: 8, h: 6 }]);
  });

  it('keeps one copy per map, the one of the first pin', () => {
    expect(place([[0, 5], 'a', [7, 2]], [[19, 5], 'a', [0, 2]]).map((c) => c.side)).toEqual(['left']);
  });

  it('leaves out pins that lead nowhere, to this map or to a map that is gone', () => {
    const pins = linked([[0, 5], 'gone', [0, 0]], [[0, 5], 'home', [3, 3]]);
    pins.set('note', { map_id: 'home', col: 1, row: 1 });
    expect(connectedMaps(pins, maps, 'home', GAP)).toEqual([]);
  });

  it('gives a player only the maps that a pin shows', () => {
    const pins = linked([[0, 5], 'a', [7, 2]], [[19, 5], 'b', [0, 2]]);
    pins.set('out-1', { ...pins.get('out-1'), shows_map: true });
    const seen = (options) => connectedMaps(pins, maps, 'home', GAP, options).map((c) => c.mapId);
    expect(seen({ gm: true })).toEqual(['a', 'b']);
    expect(seen({ gm: false })).toEqual(['b']);
  });

  it('pushes neighbours of one side apart, by as little as it takes', () => {
    const [a, b] = place([[4, 0], 'a', [4, 5]], [[8, 0], 'c', [15, 7]]);
    expect(a).toMatchObject({ x: 0 });
    expect(overlap(a, b)).toBe(false);
    expect(b).toMatchObject({ side: 'top', x: 8 + GAP });
  });

  it('pushes neighbours of two sides apart where they meet at a corner', () => {
    const [a, b] = place([[0, 1], 'b', [11, 29]], [[1, 0], 'c', [29, 7]]);
    expect([a.side, b.side]).toEqual(['left', 'top']);
    expect(overlap(a, b)).toBe(false);
  });
});

describe('copyAt', () => {
  it('finds the copy under a point, in squares of the active map', () => {
    const copies = place([[19, 5], 'a', [0, 2]]);
    expect(copyAt(copies, 22, 4)?.mapId).toBe('a');
    expect(copyAt(copies, 20.5, 4)).toBeNull();
  });
});

describe('sidePins', () => {
  it('puts a pin in the middle of the side and one on the opposite side', () => {
    expect(sidePins(maps.get('home'), maps.get('a'), 'left')).toEqual([{ col: 0, row: 5 }, { col: 7, row: 3 }]);
    expect(sidePins(maps.get('home'), maps.get('a'), 'bottom')).toEqual([{ col: 10, row: 9 }, { col: 4, row: 0 }]);
  });
});
