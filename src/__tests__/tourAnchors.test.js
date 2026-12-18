// Every tour step points at a `data-tour` id, so a renamed or deleted
// element would leave a step with nothing to point at. The scan reads
// source text, so it holds for elements that only render in some modes.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GM_TOUR, PLAYER_TOUR } from '../ui/tour/tour-steps.js';
import { FIRST_USE_STEPS } from '../ui/first-use-hints.js';
import { tableTourFor } from '../ui/table/guide/table-tour.js';
import { TABLE_HINT, tableHintSteps } from '../ui/table/guide/table-hints.js';
import { CHAPTERS } from '../ui/table/guide/guide-topics.js';
import { listSourceFiles } from './helpers/source-files.js';

const SRC = join(process.cwd(), 'src');
const sources = listSourceFiles(SRC, /\.jsx?$/).map((f) => readFileSync(f, 'utf8')).join('\n');

const declared = new Set(
  [...sources.matchAll(/'data-tour':\s*'([a-z-]+)'/g)].map((m) => m[1]),
);
const guideAnchors = CHAPTERS.flatMap((c) => c.topics).flatMap(({ show }) => (show ? [show.anchor, show.phoneAnchor] : [])).filter(Boolean);
const stepAnchors = new Set([
  ...GM_TOUR, ...PLAYER_TOUR, ...tableTourFor({ isGM: true }), ...tableTourFor({ isGM: false }), ...Object.values(FIRST_USE_STEPS).flat(),
  ...Object.values(TABLE_HINT).flatMap((id) => [...tableHintSteps(id), ...tableHintSteps(id, { phone: true })]),
].map((s) => s.anchor).concat(guideAnchors));

describe('tour anchors', () => {
  it('every tour, hint and guide anchor is a data-tour attribute in src', () => {
    const missing = [...stepAnchors].filter((id) => !declared.has(id));
    expect(missing, `no data-tour="${missing.join('", "')}" in src`).toEqual([]);
  });

  it('every data-tour attribute in src is used by a tour, a hint or the guide', () => {
    const unused = [...declared].filter((id) => !stepAnchors.has(id));
    expect(unused, `no tour step uses ${unused.join(', ')}`).toEqual([]);
  });
});
