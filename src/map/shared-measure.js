import { EVENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { sendEphemeralEvent } from '../utils/ephemeral-events.js';

// Timeline sends stay slow because each one is stored in room history.
export const MEASURE_SEND_INTERVAL_MS = 500;
export const MEASURE_EPHEMERAL_INTERVAL_MS = 250;
export const MEASURE_SHOW_MS = 3000;

const FRAC_SCALE = 10000;
/** The most corners a line may have, so that a received one stays cheap to draw. */
export const MAX_CORNERS = 20;
const FRAC_KEYS = ['x1_frac', 'y1_frac', 'x2_frac', 'y2_frac'];

const isFrac = (n) => Number.isFinite(n) && n >= 0 && n <= FRAC_SCALE;
const areCorners = (points) => Array.isArray(points) && points.length <= MAX_CORNERS
  && points.every((p) => Array.isArray(p) && p.length === 2 && p.every(isFrac));

export function shareMeasure(mr, start, end, { final = false } = {}) {
  const map = mr.state.map;
  if (!map || !mr.state.sendRoomEvent || !start || !end) return;
  const now = Date.now();
  const interval = mr.state.canSendEphemeral?.(EVENT_TYPES.MEASURE)
    ? MEASURE_EPHEMERAL_INTERVAL_MS
    : MEASURE_SEND_INTERVAL_MS;
  if (!final && now - (mr._measureSentAt || 0) < interval) return;
  mr._measureSentAt = now;
  const w = map.width_cells * map.cell_px;
  const h = map.height_cells * map.cell_px;
  const corners = mr._measureCorners ?? [];
  const frac = (n, whole) => Math.round((n / whole) * FRAC_SCALE);
  sendEphemeralEvent(mr.state, EVENT_TYPES.MEASURE, {
    map_id: map.id,
    x1_frac: frac(start.x, w),
    y1_frac: frac(start.y, h),
    x2_frac: frac(end.x, w),
    y2_frac: frac(end.y, h),
    // Older clients read the two ends only and draw a straight line.
    ...(corners.length > 0 ? { points: corners.map((p) => [frac(p.x, w), frac(p.y, h)]) } : {}),
  }).catch((err) => logger.warn('MapRenderer', 'shareMeasure send failed', err));
}

export function showRemoteMeasure(mr, sender, content) {
  const map = mr.state.map;
  if (!map || content?.map_id !== map.id || !FRAC_KEYS.every((k) => isFrac(content[k]))) return;
  if (content.points !== undefined && !areCorners(content.points)) return;
  const w = map.width_cells * map.cell_px;
  const h = map.height_cells * map.cell_px;
  mr._remoteMeasures.set(sender, {
    start: { x: (content.x1_frac / FRAC_SCALE) * w, y: (content.y1_frac / FRAC_SCALE) * h },
    end: { x: (content.x2_frac / FRAC_SCALE) * w, y: (content.y2_frac / FRAC_SCALE) * h },
    ...(content.points ? { corners: content.points.map(([x, y]) => ({ x: (x / FRAC_SCALE) * w, y: (y / FRAC_SCALE) * h })) } : {}),
  });
  if (!mr._remoteMeasureTimers) mr._remoteMeasureTimers = new Map();
  clearTimeout(mr._remoteMeasureTimers.get(sender));
  mr._remoteMeasureTimers.set(sender, setTimeout(() => {
    mr._remoteMeasureTimers?.delete(sender);
    mr._remoteMeasures?.delete(sender);
    mr.render();
  }, MEASURE_SHOW_MS));
  mr.render();
}

export function clearRemoteMeasures(mr) {
  if (mr?._remoteMeasureTimers) {
    for (const t of mr._remoteMeasureTimers.values()) clearTimeout(t);
    mr._remoteMeasureTimers.clear();
  }
  mr?._remoteMeasures?.clear();
}
