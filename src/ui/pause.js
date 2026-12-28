/**
 * Pause and resume. The pause is a message to people: nothing is blocked. The
 * sender is read only for trust, and must not reach a row, a spoken line or a notification.
 */
import { ACTION_TYPES, EVENT_TYPES, LOG_KINDS, VTT_ACTION_FIELD } from '../utils/constants.js';
import { buildVttAction } from '../chat/vtt-action.js';
import { trustVttAction } from '../chat/vtt-action-trust.js';
import { pauseSignal } from '../state/ui-signals.js';
import { announce } from './notifications.js';

const LINES = {
  [ACTION_TYPES.PAUSE]: 'The game is paused.',
  [ACTION_TYPES.RESUME]: 'The game goes on.',
};

export const isPauseAction = (action) => Object.hasOwn(LINES, action?.type ?? '');

/** The story line of a pause event from history, or null when its sender may not send it. */
export function pauseLine(ui, sender, action, at) {
  if (!trustVttAction(ui.state, sender, action)) return null;
  if (at >= pauseSignal.value.at) pauseSignal.value = { paused: action.type === ACTION_TYPES.PAUSE, at };
  return LINES[action.type];
}

function pauseNow(ui, type) {
  const paused = type === ACTION_TYPES.PAUSE;
  const changed = paused !== pauseSignal.value.paused;
  pauseSignal.value = { paused, at: Infinity };
  if (!changed) return;
  ui._log(LOG_KINDS.NOTE, LINES[type]);
  announce(ui, LINES[type], 'vtt-sr-critical');
}

/** Takes the CHAT_MESSAGE detail of a pause or resume. */
export function logPause(ui, { sender, vttAction, eventId, historical, ts }) {
  if (ui._seenLogEventIds.has(eventId)) return;
  ui._seenLogEventIds.add(eventId);
  if (historical) {
    const line = pauseLine(ui, sender, vttAction, ts);
    if (line) ui._log(LOG_KINDS.NOTE, line, { historical, at: ts });
  } else if (trustVttAction(ui.state, sender, vttAction)) {
    pauseNow(ui, vttAction.type);
  }
}

/** Shows here only once the room has it, so nobody believes in a pause the others never got. */
export async function sendPause(ui, type) {
  const extra = { [VTT_ACTION_FIELD]: buildVttAction(type) };
  if (await ui.chat._send(LINES[type], extra, EVENT_TYPES.ACTION_EVENT)) pauseNow(ui, type);
}
