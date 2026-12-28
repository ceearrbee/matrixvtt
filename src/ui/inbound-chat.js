/**
 * Logs one CHAT_MESSAGE event: whisper filtering,
 * speaker resolution, the log line, the speech bubble and the screen
 * reader announcement.
 */

import { isWhisperVisible } from './chat-helpers.js';
import { formatChatLogEntry, isLongBody } from './chat-log-format.js';
import { memberDisplayName } from './member-name.js';
import { canSpeakAsToken, isTokenAnnounceable, isTokenVisibleToPlayer } from '../state/reader.js';
import { showOthersThrow } from '../state/ui-signals.js';
import { trustVttAction } from '../chat/vtt-action-trust.js';
import { ACTION_TYPES } from '../utils/constants.js';
import { isPauseAction, logPause } from './pause.js';
import { wikilinkTargets } from './wikilink-refs.js';
import { spokenChat } from './spoken-chat.js';

/**
 * @param {any} ui
 * @param {any} detail  the CHAT_MESSAGE event detail
 */
export function logInboundChat(ui, detail) {
  const {
    sender, body, speakAsTokenId, historical, whisperTo, vttVisibility, vttGmRoom, eventId, threadOf,
    format, formatted_body, isSceneRoot, sceneTitle, vttAction, stale,
  } = detail;
  // First, so that nothing below names the person who paused.
  if (isPauseAction(vttAction)) return logPause(ui, detail);
  const msgtype = detail.msgtype || 'm.text';
  const visibility = { sender, whisper_to: whisperTo, vtt_visibility: vttVisibility, vtt_gm_room: vttGmRoom };
  if (!isWhisperVisible(visibility, ui.widgetManager?.userId, ui.state.isGM())) return;

  const verifiedSpeakAs = speakAsTokenId && canSpeakAsToken(ui.state, sender, speakAsTokenId)
    ? speakAsTokenId
    : null;
  const tokenId = verifiedSpeakAs || ui._findTokenForSender(sender);
  const token = tokenId ? ui.state.tokens.get(tokenId) : null;
  const senderName = token?.name ?? memberDisplayName(ui, sender) ?? '?';
  const targets = wikilinkTargets(ui.state);
  const { kind, html } = formatChatLogEntry({
    body,
    msgtype,
    senderName,
    whisperToName: memberDisplayName(ui, whisperTo),
    // Only a speak-as event makes the token a persona. The viewer-side
    // sender-to-owned-token fallback is not a persona claim and must not
    // trigger the body-already-prefixed dedup.
    personaName: verifiedSpeakAs ? (token?.name ?? null) : null,
    isSceneRoot: !!isSceneRoot,
    sceneTitle,
    visibility,
    fmt: { format, formatted_body, resolveEntity: targets },
  });
  const forEveryone = !whisperTo && !vttVisibility && !vttGmRoom;
  const alreadyLogged = !!eventId && !!ui._seenLogEventIds?.has(eventId);
  const action = trustVttAction(ui.state, sender, vttAction ?? null);
  ui._log(kind, html, {
    eventId: eventId ?? null, sender, threadOf: threadOf ?? null, msgtype,
    isSceneRoot: !!isSceneRoot, sceneTitle: sceneTitle ?? null,
    long: isLongBody(body), action, historical: !!historical || !!stale, at: historical || stale ? detail.ts : undefined,
  });

  // Every client floats a live result from the echoed event, so the acting
  // client and the others see the same thing. Backfill, late arrivals and
  // repeats do not float.
  if (action && !historical && !stale && !alreadyLogged) {
    ui.mapRenderer?.showActionFloat?.(action);
    if (action.roll?.dice && forEveryone && sender !== ui.widgetManager?.userId) {
      const actor = ui.state.tokens.get(action.actor_token_id);
      const thrower = actor && isTokenAnnounceable(ui.state, actor) ? actor : token;
      const { dice, ...rest } = action.roll;
      showOthersThrow({ ...rest, ...dice, who: ui.state.characters?.get(action.character_id)?.name ?? thrower?.name ?? senderName, color: dice.color ?? thrower?.color });
    }
  }

  // An action announcement is a game event, not something the token said.
  const spoken = !isSceneRoot && !whisperTo && msgtype !== 'm.notice' && !vttAction;
  // A bubble shows where its speaker stands, which fog may hide from this viewer.
  if (spoken && !historical && token && isTokenVisibleToPlayer(ui.state, token) && ui.mapRenderer?.showSpeechBubble) {
    ui.mapRenderer.showSpeechBubble(tokenId, body);
  }
  // Live chat goes to the polite live region so screen-reader users hear
  // incoming messages without polling the log. The initiative effect speaks turns.
  if (!historical && vttAction?.type !== ACTION_TYPES.TURN) {
    const region = document.getElementById('vtt-sr-announcements');
    if (region) region.textContent = spokenChat({ name: senderName, body, isPrivate: !forEveryone, targets });
  }
}
