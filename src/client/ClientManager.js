/**
 * ClientManager
 * Drop-in replacement for WidgetManager for the standalone external frontend.
 * Implements the same public interface using the refactored MatrixClient.
 */

import { MatrixClient } from './MatrixClient.js';
import { MatrixApiAdapter } from './MatrixApiAdapter.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { computeNewPowerLevels } from '../widget/capabilities.js';
import { assertJoinRule, guestAccessStateEvents } from '../utils/join-rules.js';
import { getRefresherFor } from './token-refresh.js';
import { roomAccessFor } from '../utils/room-access.js';
import { logger } from '../utils/logger.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';
import { retryOnRateLimit } from '../utils/matrixRetry.js';
import { ensureGmRoom } from './gm-room.js';
import { canSendToDevice, sendToDeviceMembers } from './client-ephemeral.js';
import { accessTokenSignal, homeserverSignal, mediaDownloaderSignal } from '../state/ui-signals.js';
import { GM_POWER_LEVEL, powerLevelOf } from '../state/reader.js';
import { roomCreators, withCreators } from '../state/room-creators.js';

export class ClientManager {
  constructor({ matrixClientClass = MatrixClient } = {}) {
    this._matrixClientClass = matrixClientClass;
    this.userId = null;
    this.roomId = null;
    this.isWidgetStub = false;
    this.isAppClient = true;
    this.canLeave = true;
    this.canUploadMedia = true;
    this.userIdResolved = true;
    this.widgetApi = null;

    this._client = null;
    this._apiAdapter = null;
    this._canEditCache = { value: null, expiry: 0 };
    this.serverCapabilities = null;
  }

  /**
   * Fetch `mxc://` media with this session's access token. Matrix 1.11
   * moved downloads behind authentication and Synapse enforces it, so
   * the URL cannot simply be handed to an `<img>`. With a `size`, asks
   * for a thumbnail, and takes the full image when the server has none.
   */
  async downloadMedia(mxc, size) {
    if (typeof mxc !== 'string' || !mxc.startsWith('mxc://')) return null;
    const token = this._client?.accessToken;
    if (!token) return null;
    const path = mxc.slice(6);
    const base = this.homeserver || `https://${path.split('/')[0]}`;
    const thumb = size ? `thumbnail/${path}?width=${size.width}&height=${size.height}&method=scale` : null;
    const get = (bearer, endpoint = thumb ?? `download/${path}`) => fetch(`${base}/_matrix/client/v1/media/${endpoint}`, {
      headers: { Authorization: `Bearer ${bearer}` },
    });
    const refresher = getRefresherFor(this.userId);
    const spentRefreshToken = refresher?.refreshToken();
    let bearer = token;
    let res = await get(bearer);
    // An OIDC access token lasts minutes. Refresh once and retry, so an
    // expired token is not mistaken for a server without authenticated media.
    // The refresher skips the exchange when another caller already did it.
    if (res.status === 401 && refresher) {
      await refresher.refresh(spentRefreshToken);
      bearer = refresher.accessToken();
      res = await get(bearer);
    }
    if (thumb && res.status === 404) res = await get(bearer, `download/${path}`);
    if (!res.ok) throw Object.assign(new Error(`media fetch failed: ${res.status}`), { status: res.status });
    return res.blob();
  }

  /** Hand the media cache this session's way of reading media. */
  publishMediaDownloader() {
    mediaDownloaderSignal.value = (mxc, size) => this.downloadMedia(mxc, size);
  }

  get homeserver() { return this._client?.homeserver ?? null; }
  getEarliestRetryTime() { return 0; }

  /**
   * Call this before init() to provide login credentials and room selection.
   */
  setCredentials(homeserver, accessToken, userId, roomId) {
    this._client = new this._matrixClientClass({ homeserver, accessToken, userId });
    this.userId = userId;
    this.roomId = roomId;
    homeserverSignal.value = this.homeserver;
    accessTokenSignal.value = accessToken;
    this.publishMediaDownloader();
  }

  /**
   * Initialise the adapter. Called by app-client.js after setCredentials().
   */
  async init(yjsManager = null) {
    if (!this._client) {
      throw new Error('[ClientManager] setCredentials() must be called before init()');
    }
    // Idempotent: a second init() call must not start the SDK twice or
    // leak the prior api adapter. The second call IS still load-bearing
    // for late Yjs wiring: app-client.js calls init() without a Yjs
    // manager (StateManager hasn't been constructed yet), then
    // StateManager.init() calls widgetManager.init(this.yjs) - without
    // this attach the YjsMatrixTransport would never come up and no
    // com.matrixvtt.yjs.update events would broadcast.
    if (this._apiAdapter) {
      if (yjsManager) this._apiAdapter._attachYjs(yjsManager);
      return;
    }

    await this._client.start();
    // destroy() ran while the SDK was starting.
    if (!this._client.sdk) return;

    this._apiAdapter = new MatrixApiAdapter(this._client, this.roomId, yjsManager);
    this.widgetApi = this._apiAdapter;

    // misconfigured homeservers are visible in the console (the
    // legacy `.catch(() => {})` silently dropped the error and left
    // `serverCapabilities` null with no signal that the call failed).
    this._client.sdk.getCapabilities()
      .then((caps) => { this.serverCapabilities = caps; })
      .catch((err) => {
        logger.warn('ClientManager', 'getCapabilities() failed; serverCapabilities will stay null:', err?.message || err);
      });
  }

  getApi() {
    return this._apiAdapter;
  }

  getYjsTransport() {
    return this._apiAdapter?._yjsTransport ?? null;
  }

  // Cross-room library operations need the raw client; only standalone
  // (app) mode exposes it. Widget mode returns null (single-room scoped).
  getMatrixClient() {
    return this._client;
  }

  getRateLimitWait() {
    // The SDK and our internal throttler handle this. 
    // Return 0 as we don't want external queues to double-throttle.
    return 0;
  }

  async sendStateEvent(type, stateKey, content) {
    return this._client.sendVTTEvent(this.roomId, type, stateKey, content);
  }

  async getRoomState() {
    const sdk = this._client.sdk;
    const room = sdk.getRoom(this.roomId);
    if (room) {
      // getStateEvents() with no type returns [] on the real SDK, so walk the map.
      return [...room.currentState.events.values()]
        .flatMap(byKey => [...byKey.values()])
        .map(e => ({
          type: e.getType(),
          state_key: e.getStateKey(),
          content: e.getContent(),
          event_id: e.getId()
        }));
    }
    // /sync hasn't yet delivered the room - fetch state directly via the
    // SDK's GET /rooms/{id}/state. (sdk.roomState, not getRoomState.)
    return sdk.roomState(this.roomId);
  }

  async sendRoomEvent(type, content) {
    return this._client.sendVTTEvent(this.roomId, type, null, content);
  }

  canUseGmRoom() {
    return true;
  }

  async sendGmRoomEvent(type, content, gmUserIds) {
    const roomId = await ensureGmRoom(this._client, {
      campaignRoomId: this.roomId,
      campaignName: this._client.sdk.getRoom(this.roomId)?.name,
      myUserId: this.userId,
      gmUserIds,
    });
    return this._client.sendVTTEvent(roomId, type, null, content);
  }

  async redactEvent(eventId) {
    return retryOnRateLimit(() => this._client.sdk.redactEvent(this.roomId, eventId));
  }

  canSendEphemeral(type) { return canSendToDevice(this, type); }

  sendEphemeral(type, content) { return sendToDeviceMembers(this, type, content); }

  async getUserPowerLevel() {
    const sdk = this._client.sdk;
    const room = sdk.getRoom(this.roomId);
    if (room) return room.getMember(this.userId)?.powerLevel ?? 0;
    // /sync hasn't yet delivered the room - common immediately after
    // createRoom, since the wizard fires before the new room reaches the
    // SDK store. Read power levels straight off the homeserver via the
    // SDK's roomState so the creator sees the GM wizard instead of
    // "Waiting for GM".
    const { powerLevels, creators } = await this._readServerPowerLevels();
    return powerLevelOf(withCreators(powerLevels, creators), this.userId);
  }

  /** Power levels and creators straight from the homeserver, for a room /sync has not delivered yet. */
  async _readServerPowerLevels() {
    let state;
    try {
      state = await retryOnRateLimit(() => this._client.sdk.roomState(this.roomId));
    } catch (err) {
      throw new VTTError(ErrorType.NETWORK, `Failed to get power level: ${err?.message}`, err);
    }
    const find = (type) => (Array.isArray(state) ? state.find(e => e.type === type) : undefined);
    return { powerLevels: find(EVENT_TYPES.POWER_LEVELS)?.content ?? null, creators: roomCreators(find(EVENT_TYPES.ROOM_CREATE)) };
  }

  async canEditRoomState() {
    const now = Date.now();
    if (now < this._canEditCache.expiry) return this._canEditCache.value;
    const result = (await this.getUserPowerLevel()) >= GM_POWER_LEVEL;
    this._canEditCache = { value: result, expiry: now + 30000 };
    return result;
  }

  // Errors propagate: the caller (ensurePlayerPowerLevels) owns the
  // retry and the user-facing surfacing. Swallowing here made a failed
  // GM/player split invisible until players hit generic write errors.
  async setRoomPowerLevels(gmUserIds = []) {
    const sdk = this._client.sdk;
    const room = sdk.getRoom(this.roomId);
    const { powerLevels: current, creators } = room ? this._storedPowerLevels(room) : await this._readServerPowerLevels();
    // Writing from nothing would reset every level in the room, the creator's included.
    if (!current) throw new VTTError(ErrorType.STATE_WRITE, 'Could not read the room power levels, so none were changed.');
    const newPowerLevels = computeNewPowerLevels(current, gmUserIds, creators);
    await this.sendStateEvent(EVENT_TYPES.POWER_LEVELS, '', newPowerLevels);
    this._canEditCache = { value: null, expiry: 0 };
  }

  _storedPowerLevels(room) {
    const createEvent = room.currentState.getStateEvents(EVENT_TYPES.ROOM_CREATE, '');
    return {
      powerLevels: room.currentState.getStateEvents(EVENT_TYPES.POWER_LEVELS, '')?.getContent() ?? null,
      creators: roomCreators(createEvent && { sender: createEvent.getSender(), content: createEvent.getContent() }),
    };
  }

  async getRoomMembers() {
    const sdk = this._client.sdk;
    const room = sdk.getRoom(this.roomId);
    if (!room) return [];

    return room.getJoinedMembers().map(m => ({
      userId: m.userId,
      displayname: m.name || m.userId,
      inCall: false // Call membership would need more complex logic with current SDK
    }));
  }

  async getPendingKnocks() {
    const room = this._client.sdk.getRoom(this.roomId);
    if (!room) return [];
    return room.getMembersWithMembership('knock').map((m) => ({
      userId: m.userId,
      displayname: m.name || m.userId,
      reason: m.events?.member?.getContent?.()?.reason ?? '',
    }));
  }

  async inviteUser(userId) {
    return this._client.sdk.invite(this.roomId, userId);
  }

  async setJoinRule(rule) {
    assertJoinRule(rule);
    return this.sendStateEvent(EVENT_TYPES.JOIN_RULES, '', { join_rule: rule });
  }

  async setGuestAccess(enabled) {
    for (const { type, content } of guestAccessStateEvents(enabled)) {
      await this.sendStateEvent(type, '', content);
    }
  }

  getRoomAccess() {
    return roomAccessFor(this._client, this.roomId);
  }

  async kickUser(userId, reason = 'Kicked by GM') {
    return this._client.sdk.kick(this.roomId, userId, reason);
  }

  async banUser(userId, reason = 'Banned by GM') {
    return this._client.sdk.ban(this.roomId, userId, reason);
  }

  async setDisplayName(displayName) {
    // Per-room member event, not the global /profile API, so the rename
    // stays scoped to this room (/myroomnick, not /nick).
    return this._client.setRoomDisplayName(this.roomId, displayName);
  }

  async uploadMedia(file) {
    const res = await this._client.sdk.uploadContent(file);
    return res.content_uri;
  }

  destroy() {
    this._apiAdapter?.stopSync();
    this._client?.stop();
    this._apiAdapter = this.widgetApi = null;
  }
}
