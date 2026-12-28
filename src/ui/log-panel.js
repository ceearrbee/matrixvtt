/**
 * Activity-log producers + transport helpers. Preact
 * `LogPanel.jsx` owns the rendered tree; this file only writes entries
 * and exposes the history-replay path.
 */

import { LOG_KINDS, EVENT_TYPES, VTT_ACTION_FIELD } from '../utils/constants.js';
import { parseVttAction } from '../utils/schemas/vtt-action.js';
import { trustVttAction } from '../chat/vtt-action-trust.js';
import { bumpLogVersion } from '../state/ui-signals.js';
import { updateSpotlight } from './log-spotlight.js';
import { CHAT_MSGTYPES } from '../chat/timeline-intake.js';
import { logger } from '../utils/logger.js';
import { VTTError, ErrorType, showErrorNotification } from '../utils/errorHandling.js';
import { setSyncPhase } from './sync/sync-progress.js';
import { formatChatLogEntry, isLongBody } from './chat-log-format.js';
import { isWhisperVisible } from './chat-helpers.js';
import { memberDisplayName } from './member-name.js';
import { canSpeakAsToken } from '../state/reader.js';
import { isPauseAction, pauseLine } from './pause.js';
import { wikilinkTargets } from './wikilink-refs.js';

// Names an entry the room gave no event id, for as long as the page is open.
let localIds = 0;

const MAX_LOG_ENTRIES = 2000;

const clockTime = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// The log is newest first. An entry from the past goes above everything that is not newer.
function insertByTime(activityLog, entry) {
  const i = activityLog.findIndex((e) => (e.at ?? 0) <= entry.at);
  activityLog.splice(i === -1 ? activityLog.length : i, 0, entry);
}

/**
 * Add an entry to the activity log.
 *
 * Used to also auto-switch to the Log tab. That was disorienting and
 * actively harmful: an action initiated on the GM tab (rolling a loot
 * table) would yank the user to Log mid-click, letting the follow-up
 * land on whatever the Log placed under the cursor - including the
 * per-entry "+" reaction button, which opens the emoji picker. The
 * Log tab is reachable on demand; entries accrue silently meanwhile.
 *
 * Pass `opts` with `{ eventId, sender }` for Matrix-backed entries so
 * the rendering layer can attribute reactions to the right message.
 * `opts.historical` marks a replayed event, which never moves the spotlight.
 * `opts.at` is the time of an event from the past, which sets its place.
 * Synthesised entries (dice, combat, etc.) omit opts and get null
 * fields.
 */
export function log(ui, kind, html, opts = {}) {
  const eventId = opts.eventId ?? null;
  // Matrix-backed entries dedupe by event_id. Two distinct code paths
  // can both reach log() for the same event - chat-send's local echo
  // after a successful send, plus the sync-echo path through
  // _onChat - and one of them may double-fire when the filter for
  // "own message" misses (e.g. mismatched userId normalization).
  // Synthetic entries (dice, combat, etc.) leave eventId null and
  // never collide.
  if (eventId && ui._seenLogEventIds?.has(eventId)) return;
  if (eventId && ui._seenLogEventIds) ui._seenLogEventIds.add(eventId);

  const at = opts.at ?? Date.now();
  const text = html.replace(/<[^>]+>/g, '');
  const entry = {
    kind, html, text, ts: clockTime(at), at, eventId,
    localId: eventId ? null : `local-${++localIds}`,
    sender: opts.sender ?? null,
    msgtype: opts.msgtype ?? null,
    threadOf: opts.threadOf ?? null,
    isSceneRoot: !!opts.isSceneRoot,
    sceneTitle: opts.sceneTitle ?? null,
    long: !!opts.long,
    action: opts.action ?? null,
    live: !opts.historical,
    // An own roll has no action, so that it stays a dice row. This says which request it answers.
    answer: opts.answer,
  };
  if (opts.at) insertByTime(ui.activityLog, entry);
  else ui.activityLog.unshift(entry);
  _trimLog(ui);
  if (!opts.historical) updateSpotlight(ui.activityLog, entry);
  bumpLogVersion();
}

// Keep activityLog within MAX_LOG_ENTRIES AND prune the dedup set in lock-step
// - otherwise `_seenLogEventIds` grows unbounded across a long session even
// though the log itself is capped.
function _trimLog(ui) {
  while (ui.activityLog.length > MAX_LOG_ENTRIES) {
    const removed = ui.activityLog.pop();
    if (removed?.eventId) ui._seenLogEventIds?.delete(removed.eventId);
  }
}

export async function loadMoreHistory(ui) {
  try {
    await _loadHistoryPage(ui);
  } catch (err) {
    showErrorNotification(err instanceof VTTError
      ? err
      : new VTTError(ErrorType.NETWORK, 'Could not load older messages', err));
  }
}

/** True for history events the log shows: chat messages and action events. */
export function isChatLogEvent(e) {
  if (e.type === EVENT_TYPES.ACTION_EVENT) return true;
  return e.type === EVENT_TYPES.ROOM_MESSAGE && CHAT_MSGTYPES.has(e.content?.msgtype);
}

async function _loadHistoryPage(ui) {
  const api = ui.widgetManager?.getApi?.();
  if (!api?.getMessages || api.hasMoreHistory === false || ui._logLoadingHistory) return;

  ui._logLoadingHistory = true;
  bumpLogVersion();

  try {
    const { chunk } = await api.getMessages(100);
    const validMessages = (chunk ?? [])
      .filter(isChatLogEvent)
      .filter((e) => !ui._seenLogEventIds.has(e.event_id));
    _processHistoricalMessages(ui, validMessages);
  } finally {
    ui._logLoadingHistory = false;
    bumpLogVersion();
  }
}

// Pull one filtered page of chat history into the activity log.
async function _loadChatPage(ui, api) {
  const { chunk } = await api.getChatMessages(100);
  const validMessages = (chunk ?? [])
    .filter(isChatLogEvent)
    .filter((e) => !ui._seenLogEventIds.has(e.event_id));
  _processHistoricalMessages(ui, validMessages);
  bumpLogVersion();
}

/**
 * Page backwards until enough real chat/scene entries surface.
 *
 * Preferred path: `api.getChatMessages` - a server-side-filtered
 * m.room.message fetch, so one request returns a full page of real chat
 * even though the timeline is flooded with `com.matrixvtt.yjs.update`
 * events. Fallback (api without the method): unfiltered scrollback via
 * `_loadHistoryPage`, paging past the Yjs noise under a request budget.
 */
export async function backfillRecentHistory(ui, { minEntries = 25, maxPages = 12 } = {}) {
  const api = ui.widgetManager?.getApi?.();
  const filtered = typeof api?.getChatMessages === 'function';
  if (!filtered && !api?.getMessages) return;

  const hasMore = () => (filtered ? api.hasMoreChatHistory !== false : api.hasMoreHistory !== false);

  let pages = 0;
  try {
    while (hasMore() && pages < maxPages && ui.activityLog.length < minEntries) {
      // Progress is page-based, not entry-based: in a Yjs-heavy room the
      // entry count stalls for many pages while the paging itself advances.
      setSyncPhase('history', { label: `Loading history - page ${pages + 1} of ${maxPages}…`, done: pages, total: maxPages });
      const before = ui.activityLog.length;
      if (filtered) await _loadChatPage(ui, api);
      else await _loadHistoryPage(ui);
      pages++;
      // Reached the room start with this page adding nothing - done.
      if (ui.activityLog.length === before && !hasMore()) break;
    }
  } finally {
    setSyncPhase('history', null);
  }

  if (pages >= maxPages && ui.activityLog.length < minEntries) {
    logger.warn('log-panel',
      `history backfill hit the ${maxPages}-page budget with ${ui.activityLog.length}/${minEntries} entries`);
    const count = ui.activityLog.length;
    const text = filtered
      ? `Only ${count} chat ${count === 1 ? 'entry' : 'entries'} found in the last ${maxPages} pages of history.`
      : 'Older messages are unavailable - the room timeline is dominated by sync data.';
    ui.activityLog.push({
      kind: LOG_KINDS.NOTE, html: text, text, ts: '', eventId: null,
      sender: null, threadOf: null, isSceneRoot: false, sceneTitle: null, long: false,
    });
    bumpLogVersion();
  }
}

function _processHistoricalMessages(ui, messages) {
  const resolveEntity = wikilinkTargets(ui.state, { fallback: true });
  for (const e of messages) {
    ui._seenLogEventIds.add(e.event_id);
    const action = parseVttAction(e.content?.[VTT_ACTION_FIELD]);
    const body = e.content.body ?? '';
    const sender = e.sender?.split(':')[0]?.replace('@', '') ?? e.sender;
    const at = e.origin_server_ts ?? 0;
    const ts = at ? clockTime(at) : '';
    if (isPauseAction(action)) {
      const line = pauseLine(ui, e.sender, action, at);
      if (line) insertByTime(ui.activityLog, { kind: LOG_KINDS.NOTE, html: line, text: line, ts, at, eventId: null, localId: `local-${++localIds}`, sender: null });
      continue;
    }
    const visibility = {
      sender: e.sender,
      whisper_to: e.content.whisper_to ?? null,
      vtt_visibility: e.content.vtt_visibility ?? null,
      vtt_gm_room: e.content.vtt_gm_room === true,
    };
    if (!isWhisperVisible(visibility, ui.widgetManager?.userId, ui.state?.isGM?.())) continue;
    const text = `${sender}: ${body}`;
    const rel = e.content?.['m.relates_to'];
    const threadOf = rel?.rel_type === 'm.thread' && rel.event_id ? rel.event_id : null;
    // Preserve VTT-specific metadata so prior-session scenes show up
    // in the IconRail Scenes drawer after a fresh page load. The live
    // intake path (src/chat/timeline-intake.js) already extracts the
    // same fields - keep parity here for the backfill path.
    const isSceneRoot = e.content?.['com.vtt.scene_root'] === true;
    const sceneTitle = e.content?.['com.vtt.scene_title'] ?? null;
    const fmt = {
      format: e.content?.format ?? null,
      formatted_body: e.content?.formatted_body ?? null,
      fallback: true,
      resolveEntity,
    };
    const msgtype = e.content.msgtype ?? 'm.text';
    const rawSpeakAs = msgtype === 'm.notice' ? null : e.content['com.vtt.speak_as_token'];
    const speakAsTokenId = rawSpeakAs && canSpeakAsToken(ui.state, e.sender, rawSpeakAs) ? rawSpeakAs : null;
    const tokenId = speakAsTokenId ?? findTokenForSender(ui, e.sender);
    const token = tokenId ? ui.state?.tokens?.get?.(tokenId) : null;
    const { kind, html } = formatChatLogEntry({
      body,
      msgtype,
      senderName: token?.name ?? memberDisplayName(ui, e.sender) ?? '?',
      whisperToName: memberDisplayName(ui, visibility.whisper_to),
      personaName: speakAsTokenId ? (token?.name ?? null) : null,
      isSceneRoot,
      sceneTitle,
      visibility,
      fmt,
    });
    insertByTime(ui.activityLog, {
      kind,
      html,
      text, ts, at,
      eventId: e.event_id ?? null,
      sender: e.sender ?? null,
      msgtype,
      threadOf,
      isSceneRoot,
      sceneTitle,
      long: isLongBody(body),
      action: trustVttAction(ui.state, e.sender, action),
    });
  }
  _trimLog(ui);
}

function _esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Map a sender's Matrix user ID to a token ID via their claimed character. */
export function findTokenForSender(ui, userId) {
  if (!ui?.state?.characters || !ui?.state?.tokens) return null;
  for (const [charId, char] of ui.state.characters) {
    if (char?.claimed_by_user_id === userId) {
      for (const [tokenId, token] of ui.state.tokens) {
        if (token?.sheet_id === charId) return tokenId;
      }
    }
  }
  return null;
}
