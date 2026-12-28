/**
 * Outbound chat message send + local echo.
 * ChatIntegrator drops events sent by the local user on sync-echo,
 * so the local log entry has to happen here.
 *
 * Three speaking modes:
 *   - 'say'      → m.text; supports persona + tone (bracket prefix + com.vtt.tone)
 *   - 'describe' → m.emote; supports persona; tone is ignored
 *   - 'ooc'      → m.notice; persona and tone are dropped (OOC is always the player)
 *
 * Persona handling: when speak-as-token is set, the persona name is
 * prefixed into the outgoing body (`Sora: …` for Say, `Sora …` for
 * Describe) so non-VTT Matrix clients (Element, etc.) see the
 * in-character speaker. The `com.vtt.speak_as_token` custom field is
 * still attached for VTT clients that want token identity for bubble
 * placement and dedup. See `chat-log-format.js` for the dedup helpers.
 */

import { esc } from '../utils/domHelpers.js';
import { LOG_KINDS, EVENT_TYPES } from '../utils/constants.js';
import { VTTError, ErrorType, showErrorNotification, emitVttError } from '../utils/errorHandling.js';
import { resolveWhisperRecipient } from './chat-helpers.js';
import {
  speakAsSignal, replyContextSignal, chatModeSignal, chatToneSignal,
  activeSceneSignal,
} from '../state/ui-signals.js';
import { formatToneBody } from './chat-tones.js';
import {
  prefixBodyWithPersona, formatSayLogBody, formatEmoteLogBody, renderChatBody, isLongBody,
} from './chat-log-format.js';
import { renderMarkdown, hasMarkdown } from '../utils/renderMarkdown.js';
import { parseSlash } from './slash-commands.js';

/** @returns {'say'|'describe'|'ooc'} */
function _resolveMode() {
  const raw = chatModeSignal.value;
  if (raw === 'describe' || raw === 'ooc') return raw;
  return 'say';
}

/**
 * A bare m.text line written by the app, not typed in the composer: no
 * mode, tone, persona, thread or reply handling, and the composer's
 * state is left alone. Echoed into the sender's own log like any send.
 */
export async function sendPlainChatMessage(ui, rawValue) {
  const body = (rawValue ?? '').trim();
  if (!body) return false;

  let sendResult;
  try {
    sendResult = await ui.state.sendRoomEvent(EVENT_TYPES.ROOM_MESSAGE, { msgtype: 'm.text', body });
  } catch (err) {
    showErrorNotification(new VTTError(ErrorType.NETWORK, `Chat send failed: ${err.message}`, err));
    return false;
  }

  const myUserId = ui.widgetManager?.userId;
  const displayName = myUserId?.split(':')[0]?.replace('@', '') ?? '?';
  ui._log(LOG_KINDS.CHAT, formatSayLogBody(displayName, body), {
    eventId: sendResult?.event_id ?? null,
    sender: myUserId,
    threadOf: null,
    long: false,
  });
  return true;
}

export async function sendChatMessage(ui, rawValue) {
  const body = (rawValue ?? '').trim();
  if (!body) return false;

  // Slash-command grammar: /w, /as, /asd, /roll. Anything else falls
  // through to `kind: 'plain'` and behaves identically to the pre-
  // slash code path. The /as and /asd commands set a one-shot persona
  // name override that bypasses the speakAsSignal token lookup so an
  // ad-hoc NPC name ("/as Bartender …") doesn't change the GM's
  // current persistent persona selection.
  const slash = parseSlash(body);

  if (slash.kind === 'roll') {
    return ui.rollMacro?.(slash.formula) !== false;
  }

  let whisperTo = null;
  if (slash.kind === 'whisper') {
    const resolved = resolveWhisperRecipient(slash.toUser, ui.state?.roomMembers);
    if (resolved.error) {
      if (typeof ui._toast === 'function') ui._toast(resolved.error, 'error');
      else emitVttError(resolved.error);
      return false;
    }
    whisperTo = resolved.userId;
  }
  const personaOverride = (slash.kind === 'as' || slash.kind === 'asd')
    ? slash.personaName
    : null;
  const messageBody = (slash.kind === 'plain') ? body : slash.body;
  const slashMode = slash.kind === 'as' ? 'say'
    : slash.kind === 'asd' ? 'describe'
    : null;

  const mode = slashMode || _resolveMode();
  const tone = mode === 'say' ? chatToneSignal.value : null;
  // /as and /asd bypass the persistent persona selection - they're a
  // one-shot ad-hoc speaker, so no SPEAK_AS_TOKEN custom field.
  const speakAsTokenId = (mode !== 'ooc' && !personaOverride)
    ? (speakAsSignal.value || null)
    : null;
  const replyCtx = replyContextSignal.value;

  const msgtype = mode === 'describe' ? 'm.emote'
    : mode === 'ooc'       ? 'm.notice'
    :                        'm.text';

  // Resolve persona name once so both the wire body and the local log
  // line can reference it. Whispers stay plain (no persona prefix) so
  // the whisper helper line reads cleanly. /as and /asd provide an
  // explicit personaOverride that beats the token lookup.
  const personaToken = speakAsTokenId ? ui.state.tokens.get(speakAsTokenId) : null;
  const personaName = personaOverride ?? personaToken?.name ?? null;
  const toneBody = mode === 'say' ? formatToneBody(tone, messageBody) : messageBody;
  const finalBody = whisperTo
    ? toneBody
    : prefixBodyWithPersona(toneBody, personaName, mode);

  const content = { msgtype, body: finalBody };
  if (hasMarkdown(finalBody)) {
    content.format = 'org.matrix.custom.html';
    content.formatted_body = renderMarkdown(finalBody);
  }
  if (speakAsTokenId) content[EVENT_TYPES.SPEAK_AS_TOKEN] = speakAsTokenId;
  if (whisperTo) content.whisper_to = whisperTo;

  // Thread routing precedence:
  //   1. Explicit reply context (user clicked the ↪ on a specific message).
  //   2. Active scene (user is in scene mode).
  //   3. None - post lands in the main room timeline.
  // Whispers ALWAYS escape any thread: a public m.thread relation
  // would leak the "private" body to anyone reading the timeline.
  const scene = activeSceneSignal.value;
  if (replyCtx && !whisperTo) {
    content['m.relates_to'] = {
      rel_type: 'm.thread',
      event_id: replyCtx.rootEventId,
      is_falling_back: true,
    };
  } else if (scene && !whisperTo) {
    content['m.relates_to'] = {
      rel_type: 'm.thread',
      event_id: scene.eventId,
      is_falling_back: true,
    };
  }

  if (mode === 'say' && tone && tone.name !== 'Neutral') {
    content[EVENT_TYPES.TONE] = tone;
  }

  let sendResult;
  try {
    sendResult = await ui.state.sendRoomEvent(EVENT_TYPES.ROOM_MESSAGE, content);
  } catch (err) {
    showErrorNotification(new VTTError(ErrorType.NETWORK, `Chat send failed: ${err.message}`, err));
    return false;
  }

  if (replyCtx) replyContextSignal.value = null;
  if (mode === 'describe') chatModeSignal.value = 'say';

  // Tag the local-echo entry with the returned event_id so the sync-echo
  // path (and historical replay) dedupe against it via log()'s
  // _seenLogEventIds set.
  const eventId = sendResult?.event_id ?? null;
  const myUserId = ui.widgetManager?.userId;
  const tokenId = speakAsTokenId || ui._findTokenForSender(myUserId);
  const token = tokenId ? ui.state.tokens.get(tokenId) : null;
  // /as and /asd display under the override name, NOT the user's
  // matrix id - that's the whole point of the one-shot persona.
  const displayName =
    personaOverride ?? token?.name ?? myUserId?.split(':')[0]?.replace('@', '') ?? '?';

  const resolveEntity = {
    refs: {
      characters: ui.state?.characters,
      npcs: ui.state?.npcs,
      items: ui.state?.items,
      spells: ui.state?.spells,
      maps: ui.state?.maps,
    },
    tables: ui.state?.tables,
  };
  const fmt = content.formatted_body
    ? { format: content.format, formatted_body: content.formatted_body, resolveEntity }
    : { resolveEntity };

  const logOpts = {
    eventId,
    sender: myUserId,
    threadOf: content['m.relates_to']?.event_id ?? null,
    long: isLongBody(finalBody),
  };

  if (whisperTo) {
    const toDisplay = whisperTo.split(':')[0].replace('@', '');
    ui._log(LOG_KINDS.CHAT, `<b>${esc(displayName)}</b>, aside to <b>${esc(toDisplay)}</b>: ${esc(finalBody)}`, logOpts);
  } else if (mode === 'describe') {
    ui._log(LOG_KINDS.CHAT, formatEmoteLogBody(displayName, finalBody, personaName, fmt, resolveEntity), { ...logOpts, msgtype: 'm.emote' });
    if (tokenId && ui.mapRenderer?.showSpeechBubble) ui.mapRenderer.showSpeechBubble(tokenId, finalBody);
  } else if (mode === 'ooc') {
    const rendered = renderChatBody(finalBody, fmt);
    ui._log(LOG_KINDS.CHAT, `<span class="log-entry--ooc">Out of character, <b>${esc(displayName)}</b>: ${rendered}</span>`, { ...logOpts, msgtype: 'm.notice' });
  } else {
    ui._log(LOG_KINDS.CHAT, formatSayLogBody(displayName, finalBody, personaName, fmt, resolveEntity), logOpts);
    if (tokenId && ui.mapRenderer?.showSpeechBubble) ui.mapRenderer.showSpeechBubble(tokenId, finalBody);
  }
  return true;
}
