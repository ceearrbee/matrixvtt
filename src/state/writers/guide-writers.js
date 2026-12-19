/**
 * Guides (GM-written scripts) and their progress. Progress keys: `guideId` is
 * the room's position (gm pace) or the GM's start switch (self pace);
 * `guideId:userId` is one user's own position in a self-paced guide.
 */

import { isGM } from '../reader.js';
import { requireGM } from './require-gm.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { GUIDE_PACE } from '../../utils/constants.js';
import { validateGuide, validateGuideProgress } from '../../utils/schemas/guide.js';

// Guide ids hold no colon, so the first colon splits a key into guide and user.
function ownSelfPacedKey(sm, key) {
  const at = key.indexOf(':');
  if (at < 1 || key.slice(at + 1) !== sm.widgetManager?.userId) return false;
  return sm.yjs.guidesMap.get(key.slice(0, at))?.pace === GUIDE_PACE.SELF;
}

function keysOfGuide(sm, guideId) {
  return [...sm.yjs.guideProgressMap.keys()].filter((key) => key === guideId || key.startsWith(`${guideId}:`));
}

export async function addGuide(sm, guide) {
  requireGM(sm, 'add a guide');
  validateGuide(guide);
  sm.yjs.guidesMap.set(guide.id, guide);
}

export async function removeGuide(sm, id) {
  requireGM(sm, 'remove a guide');
  sm.yjs.doc.transact(() => {
    for (const key of keysOfGuide(sm, id)) sm.yjs.guideProgressMap.delete(key);
    sm.yjs.guidesMap.delete(id);
  });
}

export async function setGuideProgress(sm, key, position) {
  if (!isGM(sm) && !ownSelfPacedKey(sm, key)) {
    throw new VTTError(ErrorType.PERMISSION, 'You can only move your own place in a self-paced guide.');
  }
  validateGuideProgress(position);
  sm.yjs.guideProgressMap.set(key, position);
}

export async function resetGuideProgress(sm, guideId) {
  requireGM(sm, 'reset a guide');
  sm.yjs.doc.transact(() => {
    for (const key of keysOfGuide(sm, guideId)) sm.yjs.guideProgressMap.delete(key);
  });
}
