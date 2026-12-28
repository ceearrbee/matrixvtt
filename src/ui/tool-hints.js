/**
 * First-use hints for the GM's wall and light tools. A hint shows
 * once per user, and what each says lives here with its seen flag.
 */

import { readUserScoped, writeUserScoped } from '../utils/user-storage.js';
import { STORAGE_KEYS } from '../utils/constants.js';

export const TOOL_HINTS = Object.freeze({
  walls: 'Drag, or tap both ends, to draw a wall that blocks sight. Click a wall to open or close it as a door.',
  lights: 'Click the map to place a light. Players see what it lights.',
});

/** Which hint the active tool calls for, if any. */
export function hintForTool(tool) {
  if (tool === 'wall') return 'walls';
  if (tool === 'light') return 'lights';
  return null;
}

const seenKey = (hint) => `${STORAGE_KEYS.TOOL_HINT_SEEN}:${hint}`;

export function hintSeen(userId, hint) {
  try { return readUserScoped(seenKey(hint), userId) === '1'; } catch { return false; }
}

export function markHintSeen(userId, hint) {
  try { writeUserScoped(seenKey(hint), userId, '1'); } catch { /* storage blocked: it shows again next time */ }
}
