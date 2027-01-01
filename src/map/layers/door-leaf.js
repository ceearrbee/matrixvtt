/** A door as it is seen from above: two posts, and a leaf that stands off the wall while the door is open. */
import Konva from 'konva';
import { MAP_COLORS } from '../../utils/ui-constants.js';
import { doorShape, doorsInSight } from '../doors.js';
import { drawsGmView } from '../view-as-player.js';
import { syncPinBadge } from './hidden-badge.js';

const THICK_IN_SQUARES = 0.16;
const LEAST_THICK_ON_SCREEN = 5;

const thickness = (cellPx, zoom) => Math.max(cellPx * THICK_IN_SQUARES, LEAST_THICK_ON_SCREEN / zoom);

/**
 * Clears fog and darkness off the doors a player has found. They hang between
 * two squares, so the unexplored one would cover half of each.
 */
export function uncoverDoors(ctx, mr) {
  if (drawsGmView(mr)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineWidth = thickness(mr.state.map?.cell_px || 40, mr.zoom || 1) * 1.2;
  for (const door of doorsInSight(mr)) {
    const { tip } = doorShape(door);
    ctx.beginPath();
    ctx.moveTo(door.p1.x, door.p1.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function buildDoor(door, { cellPx, zoom, asked }) {
  const { length, angle, leafAngle } = doorShape(door);
  const thick = thickness(cellPx, zoom);
  const wood = { fill: MAP_COLORS.DOOR, stroke: MAP_COLORS.DOOR_EDGE, strokeWidth: Math.max(thick / 6, 1 / zoom) };
  const group = new Konva.Group({ listening: false });
  if (asked) {
    group.add(new Konva.Line({
      name: 'asked', points: [door.p1.x, door.p1.y, door.p2.x, door.p2.y],
      stroke: MAP_COLORS.MEASURE_LINE, strokeWidth: thick * 2.6, lineCap: 'round', opacity: 0.85,
    }));
  }
  const at = { x: door.p1.x, y: door.p1.y, offsetY: thick / 2, height: thick };
  group.add(new Konva.Rect({ ...at, ...wood, name: 'leaf', width: length, rotation: (leafAngle * 180) / Math.PI, cornerRadius: thick / 5 }));
  for (const offsetX of [thick / 2, thick / 2 - length]) {
    group.add(new Konva.Rect({ ...at, name: 'post', offsetX, width: thick, rotation: (angle * 180) / Math.PI, fill: MAP_COLORS.DOOR_EDGE }));
  }
  const side = thick * 1.6 + 8 / zoom;
  syncPinBadge(group, { gm_only: !door.players_see }, {
    x: (door.p1.x + door.p2.x) / 2 - Math.sin(angle) * side, y: (door.p1.y + door.p2.y) / 2 + Math.cos(angle) * side, zoom,
  });
  return group;
}
