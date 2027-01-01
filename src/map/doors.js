/** Doors. A door is a wall with `is_portal`, and players see one only with `players_see`. Pure, so tests need no stage. */
import { ptSegDistSq } from '../utils/geometry.js';
import { isInPlayerFog } from '../state/reader.js';
import { drawsGmView } from './view-as-player.js';

const isDoor = (wall) => wall?.is_portal === true;

/** An imported door has no `players_see`. It may be a secret one, so it stays with the GM. */
export const doorVisible = (wall, gm) => isDoor(wall) && (gm || wall.players_see === true);

export const doorPatch = (open) => ({ is_open: open, blocks_sight: !open, blocks_movement: !open });

export const asDoor = (wall) => ({ ...wall, is_portal: true, players_see: true, ...doorPatch(false) });

const OPEN_ANGLE = (-80 * Math.PI) / 180;

/** Direction, length and leaf of a door. The leaf hangs at `p1` and stands off the wall while the door is open. */
export function doorShape({ p1, p2, is_open: open }) {
  const length = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const leafAngle = open ? angle + OPEN_ANGLE : angle;
  const tip = { x: p1.x + Math.cos(leafAngle) * length, y: p1.y + Math.sin(leafAngle) * length };
  return { length, angle, leafAngle, tip };
}

/** What a player cannot see gives no answer to a press. A door shows from either side of its wall. */
function doorCovered(mr, door) {
  const px = mr.state.map?.cell_px || 40;
  const { p1, p2 } = door;
  const { angle } = doorShape(door);
  return [-0.25, 0.25].every((side) => isInPlayerFog(
    mr.state.activeMapId,
    Math.floor((p1.x + p2.x) / 2 / px - Math.sin(angle) * side),
    Math.floor((p1.y + p2.y) / 2 / px + Math.cos(angle) * side),
  ));
}

/** The doors of the open map that this viewer sees. */
export function doorsInSight(mr) {
  const gm = drawsGmView(mr);
  return [...(mr.state.walls?.values() ?? [])].filter((w) => w.map_id === mr.state.activeMapId
    && doorVisible(w, gm) && (gm || !doorCovered(mr, w)));
}

function nearestDoor(mr, x, y, reach) {
  let best = null;
  let least = reach ** 2;
  for (const door of doorsInSight(mr)) {
    const { p1, p2 } = door;
    const { tip } = doorShape(door);
    const far = Math.min(ptSegDistSq(x, y, p1.x, p1.y, p2.x, p2.y), ptSegDistSq(x, y, p1.x, p1.y, tip.x, tip.y));
    if (far <= least) { best = door; least = far; }
  }
  return best;
}

/** The door under a point of the map, open leaf included. */
export function doorAt(mr, x, y) {
  return nearestDoor(mr, x, y, Math.max(8, 10 / (mr.zoom || 1)));
}

/** The door within a square of a token, for the keyboard. */
export function doorBeside(mr, token) {
  if (token.map_id !== mr.state.activeMapId) return null;
  const px = mr.state.map?.cell_px || 40;
  const half = (token.size || 1) / 2;
  return nearestDoor(mr, (token.col + half) * px, (token.row + half) * px, (half + 1) * px);
}

/** How far off its line a wall may lie, in pixels, and still make room for a door. */
export const doorSlack = (map) => (map?.cell_px || 40) / 10;

/**
 * What is left of a wall once a door takes its place in it: the wall itself,
 * one or two pieces, or nothing. A wall counts as in line within `slack` pixels.
 */
export function aroundDoor(wall, door, slack) {
  const { p1, p2 } = wall;
  const length = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (length === 0) return [wall];
  const [ux, uy] = [(p2.x - p1.x) / length, (p2.y - p1.y) / length];
  const along = [];
  for (const p of [door.p1, door.p2]) {
    const [dx, dy] = [p.x - p1.x, p.y - p1.y];
    if (Math.abs(dx * uy - dy * ux) > slack) return [wall];
    along.push(dx * ux + dy * uy);
  }
  const from = Math.max(0, Math.min(...along));
  const to = Math.min(length, Math.max(...along));
  if (to - from <= slack) return [wall];
  const at = (d) => ({ x: p1.x + ux * d, y: p1.y + uy * d });
  const pieces = [];
  if (from > slack) pieces.push({ ...wall, p2: at(from) });
  if (length - to > slack) pieces.push({ ...wall, p1: at(to) });
  return pieces;
}
