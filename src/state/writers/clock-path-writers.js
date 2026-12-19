/**
 * Clocks (GM-ticked countdowns) and paths (lines between two pins). Both
 * are GM-only to write; the Yjs map is the source of truth for reads here.
 */

import { requireGM } from './require-gm.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { validateClock, validatePath } from '../../utils/schemas/content.js';

export async function addClock(sm, clock) {
  requireGM(sm, 'add a clock');
  validateClock(clock);
  sm.yjs.clocksMap.set(clock.id, clock);
}

export async function updateClock(sm, id, patch) {
  requireGM(sm, 'edit a clock');
  const existing = sm.yjs.clocksMap.get(id);
  if (!existing) return;
  const next = { ...existing, ...patch, id };
  validateClock(next);
  sm.yjs.clocksMap.set(id, next);
}

/** Moves a clock by `delta` segments within 0..segments. Returns the new clock, or null when it did not move. */
export async function tickClock(sm, id, delta) {
  requireGM(sm, 'tick a clock');
  const existing = sm.yjs.clocksMap.get(id);
  if (!existing) return null;
  const filled = Math.min(existing.segments, Math.max(0, existing.filled + delta));
  if (filled === existing.filled) return null;
  const next = { ...existing, filled };
  sm.yjs.clocksMap.set(id, next);
  return next;
}

export async function removeClock(sm, id) {
  requireGM(sm, 'remove a clock');
  sm.yjs.clocksMap.delete(id);
}

export async function addPath(sm, path) {
  requireGM(sm, 'add a path');
  validatePath(path);
  const from = sm.yjs.pinsMap.get(path.from_pin_id);
  const to = sm.yjs.pinsMap.get(path.to_pin_id);
  if (!from || !to) throw new VTTError(ErrorType.VALIDATION, 'Both pins must exist to connect them.');
  if (from.map_id !== path.map_id || to.map_id !== path.map_id) {
    throw new VTTError(ErrorType.VALIDATION, 'Both pins must be on the same map.');
  }
  sm.yjs.pathsMap.set(path.id, path);
}

export async function removePath(sm, id) {
  requireGM(sm, 'remove a path');
  sm.yjs.pathsMap.delete(id);
}
