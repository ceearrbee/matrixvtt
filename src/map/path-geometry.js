/** Pure geometry and visibility for paths, the lines drawn between two pins. */
import { ptSegDistSq } from '../utils/geometry.js';
import { pinVisible } from './view-as-player.js';

const centre = (pin, cellPx) => ({ x: (pin.col + 0.5) * cellPx, y: (pin.row + 0.5) * cellPx });

/** The line between a path's two pin centres, or null when an end pin is gone. */
export function pathSegment(path, pins, cellPx) {
  const from = pins.get(path.from_pin_id);
  const to = pins.get(path.to_pin_id);
  if (!from || !to) return null;
  const a = centre(from, cellPx);
  const b = centre(to, cellPx);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}

/** The middle of a label of `width` by `height` that lies beside the line, on its upper side. */
export function besideSegment({ x1, y1, x2, y2, mx, my }, width, height, gap) {
  const length = (Math.hypot(x2 - x1, y2 - y1) || 1) * (x2 < x1 ? -1 : 1);
  const across = { x: (y2 - y1) / length, y: (x1 - x2) / length };
  const away = Math.abs(across.x) * width / 2 + Math.abs(across.y) * height / 2 + gap;
  return { x: mx + across.x * away, y: my + across.y * away };
}

export function pathLabel({ label, cost }) {
  if (label && cost) return `${label} (${cost})`;
  return label || cost || '';
}

/** Paths on the open map. A player gets the shown ones whose two end pins are both shown. */
export function visiblePaths(paths, pins, { gm, mapId }) {
  return [...paths].filter(([, path]) => {
    if (!path || path.map_id !== mapId || !(gm || !path.gm_only)) return false;
    return [path.from_pin_id, path.to_pin_id].every((id) => {
      const pin = pins.get(id);
      return pin && pinVisible(pin, gm);
    });
  });
}

/** The path whose line passes within `threshold` pixels of (x, y), for the GM's eraser. */
export function pathAt({ paths, pins, mapId, cellPx, x, y, threshold = 8 }) {
  for (const [id, path] of visiblePaths(paths, pins, { gm: true, mapId })) {
    const seg = pathSegment(path, pins, cellPx);
    if (seg && ptSegDistSq(x, y, seg.x1, seg.y1, seg.x2, seg.y2) <= threshold * threshold) return { ...path, id };
  }
  return null;
}
