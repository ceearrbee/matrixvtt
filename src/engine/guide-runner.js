/**
 * Pure rules of a guide: where a user stands, how a beat advances, the target
 * of a check, which band a margin falls in, what an effect does to a sheet and
 * which areas are still locked. No DOM, no state.
 */

import { GUIDE_AREAS, GUIDE_PACE } from '../utils/constants.js';

export const progressKey = (guide, userId) => (guide.pace === GUIDE_PACE.SELF ? `${guide.id}:${userId}` : guide.id);

const firstPosition = (guide) => ({ beat_id: guide.beats[0].id, done: [], active: true });

/**
 * `running` is the GM's switch (the room key) and, for a self-paced guide,
 * the user not having finished it. `position` is where this user is.
 * @param {any} guide
 * @param {Map<string, any>} progress
 * @param {string} userId
 */
export function standing(guide, progress, userId) {
  const room = progress.get(guide.id);
  if (!room?.active) return { running: false, position: room ?? firstPosition(guide) };
  if (guide.pace === GUIDE_PACE.GM) return { running: true, position: room };
  const own = progress.get(progressKey(guide, userId)) ?? firstPosition(guide);
  return { running: own.active, position: own };
}

/** The first guide that is on for this user, with their place in it. */
export function runningGuide(guides, progress, userId) {
  for (const guide of guides.values()) {
    const { running, position } = standing(guide, progress, userId);
    if (running) return { guide, position };
  }
  return null;
}

export const currentBeat = (guide, position) => guide.beats.find((b) => b.id === position.beat_id) ?? guide.beats[0];

/** The position after Continue, or after a choice with a goto beat. The last beat finishes the guide. */
export function advance(guide, position, gotoId) {
  const here = currentBeat(guide, position);
  const done = position.done.includes(here.id) ? position.done : [...position.done, here.id];
  const goto = guide.beats.find((b) => b.id === gotoId);
  const next = goto ?? guide.beats[guide.beats.indexOf(here) + 1];
  return next ? { beat_id: next.id, done, active: position.active } : { beat_id: here.id, done, active: false };
}

/**
 * Areas hidden from this viewer. A GM is exempt from a gm-paced guide, which the
 * GM drives, unless looking as a player. A self-paced guide locks the GM too, so a
 * solo user sees what a player would.
 */
export function lockedAreas(guide, position, { isGM, viewAsPlayer }) {
  if (!guide.disclosure) return [];
  if (isGM && !viewAsPlayer && guide.pace === GUIDE_PACE.GM) return [];
  const here = currentBeat(guide, position);
  const shown = new Set(guide.beats.filter((b) => position.done.includes(b.id) || b === here).flatMap((b) => b.unlocks));
  return GUIDE_AREAS.filter((area) => !shown.has(area));
}

function numberAt(object, key) {
  if (!object || !Object.hasOwn(object, key)) return NaN;
  const value = object[key];
  const usable = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  return usable ? Number(value) : NaN;
}

function numberAtPath(object, path) {
  const keys = path.split('.');
  const parent = keys.slice(0, -1).reduce((o, key) => (o && Object.hasOwn(o, key) ? o[key] : undefined), object);
  return numberAt(parent, keys[keys.length - 1]);
}

/** The number to roll against: the field or target plus the modifiers. Null when the sheet has no such number. */
export function checkTarget(check, character) {
  const base = check.field !== undefined ? numberAtPath(character, check.field) : check.target;
  if (!Number.isFinite(base)) return null;
  return { base, target: base + check.modifiers.reduce((sum, m) => sum + m.value, 0) };
}

/** The first band the margin reaches. List them highest first, as dice.outcomes is. */
export function resolveBand(bands, margin) {
  return bands.find((b) => b.min_margin === undefined || margin >= b.min_margin) ?? null;
}

/**
 * The sheet change for a band's field effects: each field moves by its delta,
 * held between 0 and the sheet's own `<name>_max` (`fp_current` has `fp_max`).
 * A field the sheet does not hold as a number is left alone and named in `skipped`.
 */
export function fieldPatch(character, effects) {
  const patch = {};
  const skipped = [];
  for (const { field, delta } of effects) {
    if (field === undefined) continue;
    const current = numberAt({ ...character, ...patch }, field);
    if (!Number.isFinite(current)) {
      skipped.push(field);
      continue;
    }
    const ceiling = numberAt(character, `${field.replace(/_current$/, '')}_max`);
    const next = Math.max(0, current + delta);
    patch[field] = Number.isFinite(ceiling) ? Math.min(ceiling, next) : next;
  }
  return { patch, skipped };
}
