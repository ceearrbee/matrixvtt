/**
 * The maps that lie beside the active one. Travel pins are the links, so no
 * record of its own exists for a connection. Every place and size here is in
 * squares of the active map, with its top left corner at 0, 0.
 */
import { destinationOf } from './actions/pin-travel.js';

export const SIDES = Object.freeze(['left', 'right', 'top', 'bottom']);
const OPPOSITE = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

/**
 * @typedef {{ mapId: string, map: any, pin: any, side: string, x: number, y: number, w: number, h: number }} MapCopy
 */

/**
 * One copy for each map that a pin leads to, on the side its pin is nearest to.
 * A player gets only the maps that a GM chose to show.
 * @returns {MapCopy[]}
 */
export function connectedMaps(pins, maps, mapId, gap, { gm = true } = {}) {
  const active = maps?.get(mapId);
  if (!active || !pins) return [];
  const copies = [];
  for (const [id, pin] of pins) {
    if (pin?.map_id !== mapId || !(gm || pin.shows_map === true)) continue;
    const door = destinationOf(pins, { ...pin, id });
    const map = maps.get(door?.map_id);
    if (!map || copies.some((c) => c.mapId === door.map_id)) continue;
    const side = nearestSide(active, pin);
    const copy = { mapId: door.map_id, map, pin: { ...pin, id }, side, w: map.width_cells, h: map.height_cells };
    copies.push(besideOthers({ ...copy, ...besidePin(active, copy, door, gap) }, copies, gap));
  }
  return copies;
}

function nearestSide(map, { col, row }) {
  const away = { left: col, right: map.width_cells - 1 - col, top: row, bottom: map.height_cells - 1 - row };
  return SIDES.reduce((best, side) => (away[side] < away[best] ? side : best));
}

/** Next to its side, slid along it until the two doors are in line. */
function besidePin(active, { side, pin, w, h }, door, gap) {
  if (side === 'left') return { x: -w - gap, y: pin.row - door.row };
  if (side === 'right') return { x: active.width_cells + gap, y: pin.row - door.row };
  if (side === 'top') return { x: pin.col - door.col, y: -h - gap };
  return { x: pin.col - door.col, y: active.height_cells + gap };
}

/** Slides a copy along its side to the nearest place where it is clear of the others. */
function besideOthers(copy, others, gap) {
  const [at, length] = copy.side === 'left' || copy.side === 'right' ? ['y', 'h'] : ['x', 'w'];
  const isClear = (place) => !others.some((o) => overlaps({ ...copy, [at]: place }, o, gap));
  const places = [copy[at], ...others.flatMap((o) => [o[at] - gap - copy[length], o[at] + o[length] + gap])];
  const nearest = places.filter(isClear).sort((a, b) => Math.abs(a - copy[at]) - Math.abs(b - copy[at]))[0];
  return { ...copy, [at]: nearest };
}

function overlaps(a, b, gap) {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

/** The copy under a point given in squares of the active map. */
export function copyAt(copies, x, y) {
  return copies.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) ?? null;
}

/** Where the two pins of a new connection go: the middle of `side`, and of the opposite side there. */
export function sidePins(map, other, side) {
  return [middleOf(map, side), middleOf(other, OPPOSITE[side])];
}

function middleOf({ width_cells: w, height_cells: h }, side) {
  if (side === 'left' || side === 'right') return { col: side === 'left' ? 0 : w - 1, row: Math.floor(h / 2) };
  return { col: Math.floor(w / 2), row: side === 'top' ? 0 : h - 1 };
}

/** The maps that could be connected to the one on show: all others without a link yet. */
export function connectableMaps(state) {
  const { maps, pins, activeMapId } = state;
  if (!maps?.has(activeMapId)) return [];
  const linked = new Set(connectedMaps(pins, maps, activeMapId, 0).map((c) => c.mapId));
  return [...maps].filter(([id]) => id !== activeMapId && !linked.has(id));
}
