/**
 * Logs one CHAT_MESSAGE event: whisper filtering,
 * speaker resolution, the log line, the speech bubble and the screen
 * reader announcement.
 */

import { isWhisperVisible } from './chat-helpers.js';
import { formatChatLogEntry, isLongBody } from './chat-log-format.js';
import { memberDisplayName } from './member-name.js';
import { canSpeakAsToken } from '../state/reader.js';
import { trustVttAction } from '../chat/vtt-action-trust.js';

function entityResolver(state) {
  return {
    refs: {
      characters: state?.characters,
      npcs: state?.npcs,
      items: state?.items,
      spells: state?.spells,
      maps: state?.maps,
    },
    tables: state?.tables,
  };
}

/**
 * @param {any} ui
 * @param {any} detail  the CHAT_MESSAGE event detail
 */
export function logInboundChat(ui, detail) {
  const {
    sender, body, speakAsTokenId, historical, whisperTo, vttVisibility, vttGmRoom, eventId, threadOf,
    format, formatted_body, isSceneRoot, sceneTitle, vttAction, stale,
  } = detail;
  const msgtype = detail.msgtype || 'm.text';
  const visibility = { sender, whisper_to: whisperTo, vtt_visibility: vttVisibility, vtt_gm_room: vttGmRoom };
  if (!isWhisperVisible(visibility, ui.widgetManager?.userId, ui.state.isGM())) return;

  const verifiedSpeakAs = speakAsTokenId && canSpeakAsToken(ui.state, sender, speakAsTokenId)
    ? speakAsTokenId
    : null;
  const tokenId = verifiedSpeakAs || ui._findTokenForSender(sender);
  const token = tokenId ? ui.state.tokens.get(tokenId) : null;
  const senderName = token?.name ?? memberDisplayName(ui, sender) ?? '?';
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
    fmt: { format, formatted_body, resolveEntity: entityResolver(ui.state) },
  });
  const alreadyLogged = !!eventId && !!ui._seenLogEventIds?.has(eventId);
  const action = trustVttAction(ui.state, sender, vttAction ?? null);
  ui._log(kind, html, {
    eventId: eventId ?? null, sender, threadOf: threadOf ?? null, msgtype,
    isSceneRoot: !!isSceneRoot, sceneTitle: sceneTitle ?? null,
    long: isLongBody(body), action, historical: !!historical || !!stale,
  });

  // Every client floats a live result from the echoed event, so the acting
  // client and the others see the same thing. Backfill, late arrivals and
  // repeats do not float.
  if (action && !historical && !stale && !alreadyLogged) ui.mapRenderer?.showActionFloat?.(action);

  // An action announcement is a game event, not something the token said.
  const spoken = !isSceneRoot && !whisperTo && msgtype !== 'm.notice' && !vttAction;
  if (spoken && !historical && tokenId && ui.mapRenderer?.showSpeechBubble) {
    ui.mapRenderer.showSpeechBubble(tokenId, body);
  }
  // Live chat goes to the polite live region so screen-reader users hear
  // incoming messages without polling the log.
  if (!historical) {
    const region = document.getElementById('vtt-sr-announcements');
    if (region) region.textContent = `${senderName}: ${body}`;
  }
}
