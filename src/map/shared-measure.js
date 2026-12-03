import { EVENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { sendEphemeralEvent } from '../utils/ephemeral-events.js';

// Timeline sends stay slow because each one is stored in room history.
export const MEASURE_SEND_INTERVAL_MS = 500;
export const MEASURE_EPHEMERAL_INTERVAL_MS = 250;
export const MEASURE_SHOW_MS = 3000;

const FRAC_SCALE = 10000;
const FRAC_KEYS = ['x1_frac', 'y1_frac', 'x2_frac', 'y2_frac'];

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
  sendEphemeralEvent(mr.state, EVENT_TYPES.MEASURE, {
    map_id: map.id,
    x1_frac: Math.round((start.x / w) * FRAC_SCALE),
    y1_frac: Math.round((start.y / h) * FRAC_SCALE),
    x2_frac: Math.round((end.x / w) * FRAC_SCALE),
    y2_frac: Math.round((end.y / h) * FRAC_SCALE),
  }).catch((err) => logger.warn('MapRenderer', 'shareMeasure send failed', err));
}

export function showRemoteMeasure(mr, sender, content) {
  const map = mr.state.map;
  if (!map || content?.map_id !== map.id || !FRAC_KEYS.every((k) => Number.isFinite(content[k]) && content[k] >= 0 && content[k] <= FRAC_SCALE)) return;
  const w = map.width_cells * map.cell_px;
  const h = map.height_cells * map.cell_px;
  mr._remoteMeasures.set(sender, {
    start: { x: (content.x1_frac / FRAC_SCALE) * w, y: (content.y1_frac / FRAC_SCALE) * h },
    end: { x: (content.x2_frac / FRAC_SCALE) * w, y: (content.y2_frac / FRAC_SCALE) * h },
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
