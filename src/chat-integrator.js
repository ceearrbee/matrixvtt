/**
 * Matrix chat <-> VTT bridge.
 *
 * Owns the announcement-setting state (persisted to localStorage)
 * and the `matrix:timeline-event` listener. Incoming events are
 * dispatched to `chat/timeline-intake.js`; outbound announcements
 * and dice-roll posts live in `chat/announcements.js`.
 */

import { VTTError, ErrorType, showErrorNotification } from './utils/errorHandling.js';
import { logger } from './utils/logger.js';
import { renderMarkdown, hasMarkdown } from './utils/renderMarkdown.js';
import { STORAGE_KEYS, EVENT_TYPES, VTT_EVENTS, VTT_ACTION_FIELD } from './utils/constants.js';
import { handleTimelineEvent } from './chat/timeline-intake.js';
import { backfillRecentHistory } from './ui/log-panel.js';
import {
  postDiceRollToChat, announceDamage, announceHeal, announceCombat,
  announceMapChange, announceInitiativeOrder, announceTurn, announceMessage,
} from './chat/announcements.js';

const DEFAULT_ANNOUNCEMENTS = { damage: true, combat: true, mapChanges: true, hideGMActions: true };

function _loadAnnouncements(userId) {
  const userKey = userId ? `${STORAGE_KEYS.ANNOUNCEMENTS}:${userId}` : null;
  try {
    const userScoped = userKey ? localStorage.getItem(userKey) : null;
    const legacy = userScoped ? null : localStorage.getItem(STORAGE_KEYS.ANNOUNCEMENTS);
    const saved = JSON.parse(userScoped || legacy || 'null');
    return saved ? { ...DEFAULT_ANNOUNCEMENTS, ...saved } : { ...DEFAULT_ANNOUNCEMENTS };
  } catch {
    return { ...DEFAULT_ANNOUNCEMENTS };
  }
}

function messageContent(body, extra) {
  /** @type {Record<string, any>} */
  const content = { msgtype: 'm.text', body, ...extra };
  if (hasMarkdown(body)) {
    content.format = 'org.matrix.custom.html';
    content.formatted_body = renderMarkdown(body);
  }
  return content;
}

export class ChatIntegrator {
  constructor(clientManager, state) {
    this.clientManager = clientManager;
    this.state = state;
    this.announcements = _loadAnnouncements(clientManager?.userId);
  }

  init() {
    this._onTimelineEvent = (e) => {
      handleTimelineEvent(this, /** @type {CustomEvent} */ (e).detail).catch((err) =>
        showErrorNotification(new VTTError(ErrorType.UNKNOWN, `Chat event error: ${err.message}`, err)),
      );
    };
    window.addEventListener(VTT_EVENTS.TIMELINE_EVENT, this._onTimelineEvent);
    this._onAnnounce = (e) => {
      const { message, action } = /** @type {CustomEvent} */ (e).detail;
      this.announceMessage(message, action && { [VTT_ACTION_FIELD]: action });
    };
    window.addEventListener(VTT_EVENTS.ANNOUNCE, this._onAnnounce);
    // NB: don't replayLiveTimeline / scrollback here - at this point in
    // boot, ui._onChat hasn't been attached yet (lifecycle-init runs
    // later). Dispatched CHAT_MESSAGE events would land in a window with
    // no listener and evaporate. `hydrateFromTimeline()` runs from
    // lifecycle-init AFTER the CHAT_MESSAGE listener is in place.
  }

  /**
   * Pull historical events into activityLog. Called by lifecycle-init
   * after `_setupChatListeners` has attached `ui._onChat`. Two phases:
   *
   *   1. Replay the events the SDK processed during initial sync
   *      (already in `room.getLiveTimeline().getEvents()`).
   *   2. Scrollback further history so scenes / chat from prior
   *      sessions reach activityLog. matrix-js-sdk's initialSyncLimit
   *      caps the live timeline at ~10 events; Element fetches more on
   *      demand. We do the same so the IconRail Scenes drawer + scene
   *      cards in the chat log hydrate.
   *
   * Both phases are idempotent via `_seenLogEventIds` dedup in log().
   */
  hydrateFromTimeline(ui) {
    const api = this.clientManager?.getApi?.();
    if (!api) {
      logger.log('ChatIntegrator', 'hydrateFromTimeline skipped - no api');
      return;
    }
    const replayed = api.replayLiveTimeline?.();
    logger.log('ChatIntegrator',
      `hydrateFromTimeline: replayLiveTimeline forwarded ${replayed ?? 'undefined'}`);
    if (ui) {
      backfillRecentHistory(ui).catch((err) => logger.warn('ChatIntegrator',
        `backfillRecentHistory failed: ${err?.message || err}`));
    } else {
      logger.log('ChatIntegrator', 'hydrateFromTimeline: no ui - scrollback skipped');
    }
  }

  destroy() {
    if (this._onTimelineEvent) {
      window.removeEventListener(VTT_EVENTS.TIMELINE_EVENT, this._onTimelineEvent);
      this._onTimelineEvent = null;
    }
    if (this._onAnnounce) {
      window.removeEventListener(VTT_EVENTS.ANNOUNCE, this._onAnnounce);
      this._onAnnounce = null;
    }
  }

  handleTimelineEvent(event)          { return handleTimelineEvent(this, event); }

  /** Resolves true when the room accepted the event, false after a failed send. */
  async _send(body, extra = {}, eventType = EVENT_TYPES.ROOM_MESSAGE) {
    try {
      await this.state.sendRoomEvent(eventType, messageContent(body, extra));
      return true;
    } catch (err) {
      showErrorNotification(new VTTError(ErrorType.NETWORK, `Chat send failed: ${err.message}`, err));
      return false;
    }
  }

  async _sendToGmRoom(body, extra = {}) {
    try {
      await this.state.sendGmRoomEvent(EVENT_TYPES.ROOM_MESSAGE, messageContent(body, extra));
    } catch (err) {
      const type = err instanceof VTTError ? err.type : ErrorType.NETWORK;
      showErrorNotification(new VTTError(type, `Could not send the roll to the GM room: ${err.message}`, err));
    }
  }

  postDiceRollToChat(rollData)                        { return postDiceRollToChat(this, rollData); }
  announceDamage(tokenName, damage, newHp, maxHp, opts) { return announceDamage(this, tokenName, damage, newHp, maxHp, opts); }
  announceHeal(tokenName, heal, newHp, maxHp, opts)     { return announceHeal(this, tokenName, heal, newHp, maxHp, opts); }
  announceCombat(message, actionType)                 { return announceCombat(this, message, actionType); }
  announceMapChange(mapName)                          { return announceMapChange(this, mapName); }
  announceInitiativeOrder(order)                      { return announceInitiativeOrder(this, order); }
  announceTurn(round, name, tokenId)                  { return announceTurn(this, round, name, tokenId); }
  announceMessage(message, extra)                     { return announceMessage(this, message, extra); }

  saveAnnouncements() {
    const userId = this.clientManager?.userId;
    if (!userId) return;
    localStorage.setItem(
      `${STORAGE_KEYS.ANNOUNCEMENTS}:${userId}`,
      JSON.stringify(this.announcements),
    );
  }

  setAnnouncementSettings(settings) {
    this.announcements = { ...this.announcements, ...settings };
    try {
      this.saveAnnouncements();
    } catch (error) {
      logger.debug('ChatIntegrator', 'localStorage quota exceeded, settings not persisted', error);
    }
  }
}
