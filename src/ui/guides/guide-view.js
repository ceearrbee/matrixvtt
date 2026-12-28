/**
 * What this client sees of the running guide: which guide is on, where this
 * user stands and which areas are locked. Reads signals, so a component that
 * calls it re-renders when a guide or its progress changes.
 */
import { guidesSignal, guideProgressSignal } from '../../state/signals.js';
import { viewAsPlayerSignal } from '../../state/ui-signals.js';
import { isGuide } from '../../utils/schemas/guide.js';
import { runningGuide, lockedAreas } from '../../engine/guide-runner.js';
import { signedInUserId } from '../member-name.js';

// Room state may hold a guide an older or hostile client wrote, so only guides this build can run are shown.
const validated = new WeakMap();

export function validGuides(guides) {
  if (!validated.has(guides)) validated.set(guides, new Map([...guides].filter(([, guide]) => isGuide(guide))));
  return validated.get(guides);
}

export function runningFor(ui) {
  return runningGuide(validGuides(guidesSignal.value), guideProgressSignal.value, signedInUserId(ui));
}

export function isAreaLocked(ui, area) {
  const running = runningFor(ui);
  if (!running) return false;
  const viewer = { isGM: ui?.state?.isGM?.() === true, viewAsPlayer: viewAsPlayerSignal.value };
  return lockedAreas(running.guide, running.position, viewer).includes(area);
}
