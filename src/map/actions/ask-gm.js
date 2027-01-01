/**
 * Asking the GM to move the party to a connected map or to open a door. A
 * player's ask goes to the room as a short-lived event, and a GM's own drop
 * of a token opens the same question.
 */
import { v } from '../../utils/schemas/helpers.js';
import { EVENT_TYPES } from '../../utils/constants.js';
import { sendEphemeralEvent } from '../../utils/ephemeral-events.js';
import { showErrorNotification, VTTError, ErrorType } from '../../utils/errorHandling.js';
import { toast } from '../../ui/notifications.js';
import { asksSignal } from '../../state/ui-signals.js';
import { doorVisible } from '../doors.js';
import { destinationMapName, destinationOf } from './pin-travel.js';

/** A server keeps a message for a GM who is away, so an old ask can still arrive. */
const ASK_LASTS_MS = 5 * 60_000;

const AskSchema = v.object({
  kind: v.picklist(['travel', 'door']),
  target_id: v.pipe(v.string(), v.minLength(1)),
  ts: v.number(),
});

const addAsk = (userId, kind, targetId) => {
  asksSignal.value = [...asksSignal.value.filter((a) => a.userId !== userId), { userId, kind, targetId }];
};

function sendAsk(state, kind, targetId, wish) {
  sendEphemeralEvent(state, EVENT_TYPES.ASK, { kind, target_id: targetId, ts: Date.now() }).then(
    () => toast(null, `Sent to the GM: you ask to ${wish}.`, 'info'),
    (err) => showErrorNotification(new VTTError(ErrorType.NETWORK, 'Could not ask the GM', err)),
  );
}

/** Where a player goes through a pin. The other map keeps its name to itself until the GM shows it. */
export function travelWish(state, pin) {
  return pin.shows_map ? `go to ${destinationMapName(state, pin)}` : `go through ${pin.label || 'the marked way'}`;
}

export function askToTravel(mr, pinId) {
  const { state } = mr;
  if (state.isGM()) addAsk(state.widgetManager?.userId, 'travel', pinId);
  else sendAsk(state, 'travel', pinId, travelWish(state, state.pins.get(pinId)));
}

export const askToOpenDoor = (mr, doorId) => sendAsk(mr.state, 'door', doorId, 'open a door');

/** The pin of an ask, or null once it no longer leads anywhere from the map players are on. */
function askedPin(state, pinId) {
  const pin = state.pins.get(pinId);
  return pin?.map_id === state.roomMapId && destinationOf(state.pins, { ...pin, id: pinId }) ? { ...pin, id: pinId } : null;
}

function askedDoor(state, id) {
  const door = state.walls?.get(id);
  return door?.map_id === state.roomMapId && doorVisible(door, false) && !door.is_open ? door : null;
}

/** The pin or the closed door an ask is about, or null once there is nothing left to say yes to. */
export const askTarget = (state, { kind, targetId }) => (kind === 'door' ? askedDoor : askedPin)(state, targetId);

/** Takes an ask from the room. Only a GM keeps it. */
export function receiveAsk(state, sender, content) {
  if (!sender || !state.isGM?.()) return;
  const { success, output } = v.safeParse(AskSchema, content);
  if (!success || Date.now() - output.ts > ASK_LASTS_MS) return;
  if (askTarget(state, { kind: output.kind, targetId: output.target_id })) addAsk(sender, output.kind, output.target_id);
}
