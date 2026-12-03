import { describeError } from '../utils/errorHandling.js';
import { EVENT_TYPES } from '../utils/constants.js';

export async function sendReaction(ui, targetEventId, key) {
  try {
    await ui.state.sendRoomEvent(EVENT_TYPES.REACTION, {
      'm.relates_to': { rel_type: 'm.annotation', event_id: targetEventId, key },
    });
  } catch (e) {
    ui._toast?.(describeError('Could not add the reaction', e), 'error');
  }
}

export async function toggleReaction(ui, entry, reaction) {
  const myId = ui.widgetManager?.userId;
  const mine = reaction.senders?.includes(myId);
  if (mine && reaction.myReactionEventId) {
    try {
      await ui.widgetManager.redactEvent(reaction.myReactionEventId);
    } catch (e) {
      ui._toast?.(describeError('Could not remove the reaction', e), 'error');
    }
  } else {
    await sendReaction(ui, entry.eventId, reaction.key);
  }
}
