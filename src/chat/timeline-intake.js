/**
 * Incoming Matrix timeline events routed to the
 * right side effects: typing banner, ping overlay, damage log and chat
 * message display.
 */

import { EVENT_TYPES, VTT_EVENTS, VTT_ACTION_FIELD, ACTION_TYPES, STALE_ACTION_MS } from '../utils/constants.js';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { reactionsSignal } from '../state/signals.js';
import { isGmLevel } from '../state/reader.js';
import { showRemoteMeasure } from '../map/shared-measure.js';
import { receiveAsk } from '../map/actions/ask-gm.js';

export async function handleTimelineEvent(chat, event) {
  if (event.type === EVENT_TYPES.REACTION) return _handleReaction(chat, event);
  if (event.type === EVENT_TYPES.PING) return _handlePing(chat, event);
  if (event.type === EVENT_TYPES.MEASURE) return _handleMeasure(chat, event);
  if (event.type === EVENT_TYPES.ASK) return event._historical ? undefined : receiveAsk(chat.state, event.sender, event.content);
  if (event.type === EVENT_TYPES.DAMAGE_EVENT) return _handleDamage(chat, event);
  if (event.type === EVENT_TYPES.ROOM_MESSAGE) return _handleRoomMessage(chat, event);
  if (event.type === EVENT_TYPES.ACTION_EVENT) return _handleActionEvent(chat, event);
}

// An action event logs like an action announcement. Without a valid action
// it carries nothing to show.
function _handleActionEvent(chat, event) {
  if (!parseVttAction(event.content?.[VTT_ACTION_FIELD])) return;
  return _handleRoomMessage(chat, { ...event, content: { ...event.content, msgtype: 'm.text' } });
}

function _handleReaction(chat, event) {
  const rel = event?.content?.['m.relates_to'];
  if (rel?.rel_type !== 'm.annotation' || !rel.event_id || !rel.key) return;

  const targetId = rel.event_id;
  const key = rel.key;
  const sender = event.sender;
  const myUserId = chat.clientManager?.userId;

  const prev = reactionsSignal.value.get(targetId) ?? [];
  const existing = prev.find((e) => e.key === key);

  let next;
  if (!existing) {
    const entry = { key, count: 1, senders: [sender] };
    if (sender === myUserId) entry.myReactionEventId = event.event_id;
    next = [...prev, entry];
  } else if (existing.senders.includes(sender)) {
    next = prev; // already recorded - no change
  } else {
    next = prev.map((e) => {
      if (e.key !== key) return e;
      const updated = { ...e, count: e.count + 1, senders: [...e.senders, sender] };
      if (sender === myUserId) updated.myReactionEventId = event.event_id;
      return updated;
    });
  }

  if (next !== prev) {
    const newMap = new Map(reactionsSignal.value);
    newMap.set(targetId, next);
    reactionsSignal.value = newMap;
  }
}

function _handlePing(chat, event) {
  // Skip own echo - we already rendered locally at broadcast time.
  const myUserId = chat.clientManager?.userId;
  if (event.sender && event.sender === myUserId) return;
  const c = event.content ?? {};
  const map = chat.state.map;
  const mr = chat.state.mapRenderer;
  if (!map || !mr) return;
  // A ping from an old client names no map and shows as before.
  if (c.map_id !== undefined && c.map_id !== map.id) return;
  if (!Number.isFinite(c.x_frac) || !Number.isFinite(c.y_frac)) return;
  if (c.x_frac < 0 || c.x_frac > 10000 || c.y_frac < 0 || c.y_frac > 10000) return;
  const x = (c.x_frac / 10000) * (map.width_cells * map.cell_px);
  const y = (c.y_frac / 10000) * (map.height_cells * map.cell_px);
  const safeColor = typeof c.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.color) ? c.color : undefined;
  mr.addPing(x, y, safeColor);
  // A GM can bring everyone here. A view that moved during a drag would shift the token.
  if (c.focus === true && !event._historical && !mr.isDragging && isGmLevel(chat.state.powerLevels, event.sender)) mr.glideTo(x, y);
}

function _handleMeasure(chat, event) {
  const mr = chat.state.mapRenderer;
  if (!mr || !event.sender || event.sender === chat.clientManager?.userId) return;
  showRemoteMeasure(mr, event.sender, event.content);
}

function _handleDamage(chat, event) {
  // Skip own echo - we already recorded locally at apply time.
  const myUserId = chat.clientManager?.userId;
  if (event.sender && event.sender === myUserId) return;
  const c = event.content ?? {};
  chat.state.recordDamage?.({
    ts: c.ts,
    actor: c.actor ?? event.sender ?? null,
    target_id: c.target_id,
    target_name: c.target_name,
    delta: c.delta,
    kind: c.kind,
    source: c.source,
  });
}

/**
 * The msgtypes the chat pipeline accepts on `m.room.message` events.
 * Exported so the historical backfill path in `src/ui/log-panel.js`
 * uses the same allowlist; if only `m.text` survived the historical
 * filter, scene-roots (`m.notice`) would drop on reload.
 */
export const CHAT_MSGTYPES = new Set(['m.text', 'm.emote', 'm.notice']);

// These actions already have a local row on the acting client, so its own
// echo would show the entry twice.
const LOCAL_ROW_TYPES = new Set([ACTION_TYPES.ROLL, ACTION_TYPES.TURN, ACTION_TYPES.ROUND, ACTION_TYPES.PAUSE, ACTION_TYPES.RESUME]);

// An own live message is skipped unless it is an action announcement with no
// local row. Checked on the raw field so an invalid payload still logs as plain chat.
function isOwnActionEcho(raw) {
  return typeof raw === 'object' && raw !== null && !LOCAL_ROW_TYPES.has(raw.type);
}

// The server's `unsigned.age` has no client clock in it; origin_server_ts is
// compared with this clock, so it is the fallback when age is absent.
function isStaleEvent(event) {
  const age = event.unsigned?.age;
  if (Number.isFinite(age) && age >= 0) return age > STALE_ACTION_MS;
  const stamped = event.origin_server_ts;
  return Number.isFinite(stamped) && Date.now() - stamped > STALE_ACTION_MS;
}

function _handleRoomMessage(chat, event) {
  if (!event.content) return;
  const { msgtype, body } = event.content;
  if (!CHAT_MSGTYPES.has(msgtype)) return;

  const sender = event.sender;
  const historical = event._historical === true;
  const myUserId = chat.clientManager?.userId;

  const rawAction = event.content[VTT_ACTION_FIELD];
  const vttAction = parseVttAction(rawAction);

  // Own LIVE messages that this tab sent already have a local row, so only
  // that tab's SDK local echo is skipped. The same user's other tab has none.
  // Own HISTORICAL messages must still flow through: after a reload the local
  // row is gone and the timeline replay is the only way scene roots reach
  // activityLog.
  const skipOwnLive = sender === myUserId && event.local_echo === true && !historical && !isOwnActionEcho(rawAction);
  if (!skipOwnLive) {
    // m.notice (OOC) is always the player - ignore any persona field that
    // a non-conforming client might have attached.
    const speakAsTokenId = msgtype === 'm.notice'
      ? null
      : (event.content?.[EVENT_TYPES.SPEAK_AS_TOKEN] ?? null);
    const tone = msgtype === 'm.text' ? (event.content?.[EVENT_TYPES.TONE] ?? null) : null;
    const whisperTo = event.content?.whisper_to ?? null;
    const vttVisibility = event.content?.vtt_visibility ?? null;
    const vttGmRoom = event.content?.vtt_gm_room === true;
    const relates_to = event.content?.['m.relates_to'];
    const threadOf =
      relates_to?.rel_type === 'm.thread' && relates_to.event_id
        ? relates_to.event_id
        : null;
    // Markdown-formatted text from senders that support it. Receiver
    // re-runs renderMarkdown locally so DOMPurify always sees the
    // content (never trust foreign HTML).
    const format = event.content?.format ?? null;
    const formatted_body = event.content?.formatted_body ?? null;
    // Scene-root marker: foreign clients render the post normally;
    // we use the flag to apply chapter-break chrome in the log.
    const isSceneRoot = event.content?.['com.vtt.scene_root'] === true;
    const sceneTitle = event.content?.['com.vtt.scene_title'] ?? null;
    window.dispatchEvent(new CustomEvent(VTT_EVENTS.CHAT_MESSAGE, {
      detail: {
        sender, body, msgtype, tone,
        speakAsTokenId, historical, whisperTo, vttVisibility, vttGmRoom,
        eventId: event.event_id ?? null, ts: event.origin_server_ts, threadOf,
        format, formatted_body, isSceneRoot, sceneTitle, vttAction,
        stale: !historical && isStaleEvent(event),
      },
    }));
  }
}
