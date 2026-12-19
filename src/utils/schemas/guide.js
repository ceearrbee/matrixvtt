/**
 * Schemas for guides and their progress. A guide crosses a trust boundary
 * (campaign import, a shared pack), so every list and string has a cap.
 */

import { v, parseOrThrow, pathOf } from './helpers.js';
import { GUIDE_AREAS, GUIDE_PACE } from '../constants.js';

const text = (max) => v.pipe(v.string(), v.maxLength(max));
const label = v.pipe(v.string(), v.minLength(1), v.maxLength(200));
const number = v.pipe(v.number(), v.finite());
const list = (item, max) => v.pipe(v.array(item), v.maxLength(max));

const Effect = v.pipe(
  v.object({ field: v.optional(label), clock_id: v.optional(label), delta: number }),
  v.check((e) => (e.field === undefined) !== (e.clock_id === undefined), 'Effect needs a field or a clock_id, not both'),
  v.check((e) => e.clock_id === undefined || Number.isInteger(e.delta), 'A clock effect moves whole segments'),
);

const Band = v.object({
  min_margin: v.optional(number),
  text: text(2000),
  effects: list(Effect, 10),
});

const Check = v.pipe(
  v.object({
    label,
    field: v.optional(label),
    target: v.optional(number),
    modifiers: list(v.object({ label, value: number }), 20),
    math: v.optional(text(2000)),
    bands: list(Band, 10),
  }),
  v.check((c) => (c.field === undefined) !== (c.target === undefined), 'Check needs a field or a target, not both'),
);

const Choice = v.object({ label, feedback: text(2000), goto_beat_id: v.optional(label) });

const Beat = v.object({
  id: label,
  title: label,
  text: text(8000),
  gm_text: v.optional(text(8000)),
  unlocks: list(v.picklist(GUIDE_AREAS), GUIDE_AREAS.length),
  checks: list(Check, 10),
  choices: list(Choice, 10),
});

const noColon = v.pipe(v.string(), v.minLength(1), v.maxLength(200), v.regex(/^[^:]+$/, 'Guide id must not contain a colon'));

function beatLinksHold(guide) {
  const ids = guide.beats.map((b) => b.id);
  if (new Set(ids).size !== ids.length) return false;
  return guide.beats.every((b) => b.choices.every((c) => c.goto_beat_id === undefined || ids.includes(c.goto_beat_id)));
}

const Guide = v.pipe(
  v.object({
    id: noColon,
    name: label,
    pace: v.picklist(Object.values(GUIDE_PACE)),
    disclosure: v.boolean(),
    beats: v.pipe(list(Beat, 100), v.minLength(1)),
  }),
  v.check(beatLinksHold, 'Beat ids must be unique and each goto_beat_id must name a beat'),
);

const Progress = v.object({
  beat_id: label,
  done: list(label, 100),
  active: v.boolean(),
});

const describe = (what) => (issue) => `${what} ${pathOf(issue) || 'content'}: ${issue.message}`;

export const validateGuide = (content) => parseOrThrow(Guide, content, describe('Guide'));
export const validateGuideProgress = (content) => parseOrThrow(Progress, content, describe('Guide progress'));

/** True when `content` is a guide this build can run. Room state may hold one an older or hostile client wrote, so readers check. */
export const isGuide = (content) => v.safeParse(Guide, content).success;
