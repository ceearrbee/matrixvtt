import { readUserScoped, writeUserScoped } from '../utils/user-storage.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { rollVisibilitySignal } from '../state/ui-signals.js';

export const ROLL_VISIBILITY_MODES = [
  { id: 'public', label: 'Everyone' },
  { id: 'hidden', label: 'GM only' },
  { id: 'gm-room', label: 'GM only, private room' },
  { id: 'self', label: 'Only me' },
];

const KEY = STORAGE_KEYS.ROLL_VISIBILITY;

function isMode(value) {
  return ROLL_VISIBILITY_MODES.some((m) => m.id === value);
}

export function readRollVisibility(userId) {
  const raw = readUserScoped(KEY, userId);
  return isMode(raw) ? raw : 'public';
}

export function loadRollVisibility(userId) {
  rollVisibilitySignal.value = readRollVisibility(userId);
}

export function setRollVisibility(userId, mode) {
  if (!isMode(mode)) return;
  rollVisibilitySignal.value = mode;
  writeUserScoped(KEY, userId, mode);
}
