/** Pure steps behind the guide editor: a blank guide and beat, beat edits, and the checks that gate Save. */
import { GUIDE_AREAS, GUIDE_PACE } from '../../utils/constants.js';
import { validateGuide } from '../../utils/schemas/guide.js';

export function blankBeat(beats) {
  let n = 1;
  while (beats.some((b) => b.id === `beat-${n}`)) n += 1;
  return { id: `beat-${n}`, title: '', text: '', unlocks: [], checks: [], choices: [] };
}

export const blankGuide = (id) => ({ id, name: '', pace: GUIDE_PACE.GM, disclosure: false, beats: [blankBeat([])] });

export function patchBeat(beats, index, patch) {
  return beats.map((beat, i) => {
    if (i !== index) return beat;
    const { gm_text: gmText, ...rest } = { ...beat, ...patch };
    return gmText ? { ...rest, gm_text: gmText } : rest;
  });
}

export function moveBeat(beats, index, delta) {
  const to = index + delta;
  if (to < 0 || to >= beats.length) return beats;
  const next = [...beats];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export const toggleUnlock = (unlocks, area) =>
  GUIDE_AREAS.filter((a) => (a === area ? !unlocks.includes(a) : unlocks.includes(a)));

function schemaProblem(guide) {
  try {
    validateGuide(guide);
    return null;
  } catch (err) {
    return err.message;
  }
}

/** Why the form's guide cannot be saved yet, or null. */
export function formProblem(guide) {
  if (!guide.name.trim()) return 'Give the adventure a name.';
  const untitled = guide.beats.findIndex((b) => !b.title.trim());
  if (untitled >= 0) return `Beat ${untitled + 1} needs a title.`;
  return schemaProblem(guide);
}

/** @returns {{ guide?: any, problem?: string }} */
export function parseGuideJson(text) {
  let guide;
  try {
    guide = JSON.parse(text);
  } catch (err) {
    return { problem: `That is not valid JSON: ${err.message}` };
  }
  const problem = schemaProblem(guide);
  return problem ? { problem } : { guide };
}
