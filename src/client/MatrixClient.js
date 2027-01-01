/**
 * MatrixClient - the standalone app's Matrix transport. One instance
 * per session: it owns the matrix-js-sdk client, the connection status
 * every screen reacts to, per-event-type send throttling, and the room
 * reads and writes the VTT makes.
 *
 * `src/widget/WidgetManager.js` is the same public surface over the
 * widget API; a method added here needs its counterpart there.
 *
 * Pre-session work on a bare homeserver string (discovery, login,
 * registration) lives in `./homeserver.js`; the statics at the bottom
 * forward there, because `app.MatrixClient.X` is what the auth screens
 * call and what the e2e fake client overrides.
 */

import * as sdk from 'matrix-js-sdk';
import { VTT_EVENTS, EVENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { retryOnRateLimit } from '../utils/matrixRetry.js';
import { viaServersFor } from '../utils/matrix-ids.js';
import * as hs from './homeserver.js';
import * as oidc from './oidc-sdk.js';
import { getRefresherFor, refreshingFetch } from './token-refresh.js';

export const CLIENT_STATUS = {
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  AUTH_ERROR: 'auth_error',
  OFFLINE: 'offline',
};

export class MatrixClient {
  constructor({ homeserver, accessToken, userId }) {
    this.homeserver = MatrixClient._getHsBase(homeserver);
    this._accessToken = accessToken;
    this.userId = userId;
    const refresher = getRefresherFor(userId);

    this.sdk = null;
    this.status = CLIENT_STATUS.DISCONNECTED;
    this._statusListeners = new Set();


    // Persist the synced timeline across reloads. Without a store the SDK
    // keeps everything in memory, so a refresh refetches only the last
    // `initialSyncLimit` timeline events - and the chatty Yjs *timeline*
    // updates evict chat m.room.message events from that window, making sent
    // messages look like they vanished. An IndexedDB store keeps the timeline
    // (and sync token) on disk so chat survives a reload.
    this._store = MatrixClient._createStore(this.userId);

    this.sdk = sdk.createClient(/** @type {any} */ ({
      baseUrl: this.homeserver,
      accessToken: this.accessToken,
      userId: this.userId,
      useCrypto: false,
      // The SDK fetches TURN servers and builds a call handler that stopClient clears but never detaches.
      disableVoip: true,
      ...(refresher ? {
        refreshToken: refresher.refreshToken(),
        oauthClientId: refresher.clientId,
        fetchFn: refreshingFetch(refresher),
      } : {}),
      ...(this._store ? { store: this._store } : {}),
    }));
  }

  // OIDC sessions: the shared refresher holds the newest token, so a
  // client built after a refresh never starts with a spent one.
  get accessToken() {
    return getRefresherFor(this.userId)?.accessToken() ?? this._accessToken;
  }

  set accessToken(value) {
    this._accessToken = value;
  }

  /**
   * Build the SDK sync store. Uses an IndexedDB-backed store (so the timeline
   * persists across reloads) scoped per-user - logging in as another account
   * must never read the previous user's cache. Falls back to the SDK default
   * (in-memory) wherever IndexedDB is missing or refuses to open (SSR, tests,
   * private-mode quota errors).
   * @param {string} userId
   */
  static _createStore(userId) {
    try {
      if (typeof indexedDB === 'undefined' || !sdk.IndexedDBStore) return null;
      return new sdk.IndexedDBStore(/** @type {any} */ ({
        indexedDB,
        localStorage: typeof localStorage !== 'undefined' ? localStorage : undefined,
        dbName: `matrixvtt:${userId}`,
      }));
    } catch (err) {
      logger.warn('MatrixClient', `IndexedDB store unavailable, using memory: ${err?.message || err}`);
      return null;
    }
  }

  /**
   * Delete the persisted IndexedDB sync store for a user. Called on factory
   * reset / logout so "delete all local data" actually clears the cached
   * timeline + sync token (the store survives localStorage.clear()).
   * matrix-js-sdk prefixes the dbName we pass with "matrix-js-sdk:".
   * @param {string} userId
   */
  static deleteStoreData(userId) {
    if (typeof indexedDB === 'undefined' || !userId) return Promise.resolve();
    const dbName = `matrix-js-sdk:matrixvtt:${userId}`;
    return new Promise((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(dbName);
        req.onsuccess = req.onerror = req.onblocked = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  }

  /**
   * Start the SDK client sync loop.
   */
  async start() {
    this._setStatus(CLIENT_STATUS.CONNECTING);

    try {
      // matrix-js-sdk's emitter type unions vary across versions; treat as
      // any to cover the legacy event names we still listen on.
      const sdkAny = /** @type {any} */ (this.sdk);
      sdkAny.on('Session.logged_out', (error) => {
        if (error?.data?.errcode === 'M_UNKNOWN_TOKEN') {
          this._handleAuthError();
        }
      });

      sdkAny.on('sync', (state, _prevState, _data) => {
        // PREPARED fires once per client lifetime; recovery after an error
        // arrives as CATCHUP and then SYNCING.
        if (state === 'PREPARED' || state === 'SYNCING' || state === 'CATCHUP') {
          this._setStatus(CLIENT_STATUS.CONNECTED);
        } else if (state === 'ERROR') {
          this._setStatus(CLIENT_STATUS.OFFLINE);
        } else if (state === 'RECONNECTING') {
          this._setStatus(CLIENT_STATUS.CONNECTING);
        }
      });

      // Load the persisted store before syncing so the saved timeline (and
      // since-token) are in place; the sync then resumes incrementally rather
      // than refetching from scratch. Degrade to memory if startup fails.
      if (this._store?.startup) {
        try {
          await this._store.startup();
        } catch (err) {
          logger.warn('MatrixClient', `store startup failed, continuing degraded: ${err?.message || err}`);
        }
      }

      // 50 (not 10): the room timeline is interleaved with frequent Yjs
      // state-sync events, so a small window is almost all Yjs noise and the
      // chat/scene feed comes up empty on first paint. A wider window carries
      // real history before backfill (chat-integrator.backfillRecentHistory)
      // pages the rest in.
      await this.sdk.startClient({ initialSyncLimit: 50 });
    } catch (err) {
      logger.error('MatrixClient', 'Failed to start', err);
      this._setStatus(CLIENT_STATUS.OFFLINE);
      throw err;
    }
  }

  async stop() {
    if (this.sdk) {
      await this.sdk.stopClient();
      this.sdk = null;
    }
    this._setStatus(CLIENT_STATUS.DISCONNECTED);
  }

  onStatusUpdate(callback) {
    this._statusListeners.add(callback);
    callback(this.status);
    return () => this._statusListeners.delete(callback);
  }

  _setStatus(status) {
    if (this.status === status) return;
    this.status = status;
    this._statusListeners.forEach((cb) => cb(status));
  }

  _handleAuthError() {
    logger.error('MatrixClient', 'Auth error detected');
    this._setStatus(CLIENT_STATUS.AUTH_ERROR);
    this.stop();
    // Dispatch global event for UI to handle (e.g., redirect to login)
    window.dispatchEvent(new CustomEvent(VTT_EVENTS.ERROR, {
      detail: { message: 'Session expired. Please log in again.', code: 'AUTH_ERROR' }
    }));
  }

  async sendVTTEvent(roomId, type, stateKey, content) {
    if (this.status !== CLIENT_STATUS.CONNECTED) {
      throw new Error(`Cannot send event in status: ${this.status}`);
    }
    return this._sendImmediately(roomId, type, stateKey, content);
  }

  async _sendImmediately(roomId, type, stateKey, content) {
    // A send can race teardown; never send against a dead sdk.
    if (!this.sdk) return;
    try {
      // Honor server rate limits: the Yjs update / sync-vector firehose
      // funnels through here, and matrix.org 429s a normal editing
      // burst. The transport batches Yjs updates; retryOnRateLimit
      // backs off on `retry_after_ms` (429 only); every other error
      // still bubbles on the first attempt so auth failures below are
      // handled immediately.
      return await retryOnRateLimit(() => {
        if (stateKey !== null && stateKey !== undefined) {
          return this.sdk.sendStateEvent(roomId, type, content, stateKey);
        }
        return this.sdk.sendEvent(roomId, type, content);
      });
    } catch (err) {
      // 401 and invalid-token errors end the session. A plain 403
      // M_FORBIDDEN is a power-level rejection (e.g. a player touching
      // GM-only state) and must not tear down a healthy connection.
      const errcode = err.errcode ?? err.data?.errcode;
      const isAuthFailure =
        err.httpStatus === 401 ||
        errcode === 'M_UNKNOWN_TOKEN' ||
        errcode === 'M_MISSING_TOKEN';
      if (isAuthFailure) {
        this._handleAuthError();
      }
      throw err;
    }
  }

  async getJoinedRooms() {
    const data = await this.sdk.getJoinedRooms();
    return data?.joined_rooms ?? [];
  }

  async joinRoom(idOrAlias, extraVia = []) {
    const via = [...new Set([...extraVia, ...viaServersFor(idOrAlias)])];
    const room = await this.sdk.joinRoom(idOrAlias, via.length ? { viaServers: via } : undefined);
    return room?.roomId;
  }

  async leaveRoom(roomId) {
    await this.sdk.leave(roomId);
    try { await this.sdk.forget(roomId); }
    catch { /* leave succeeded; forget is best-effort */ }
  }

  async getRoomState(roomId) {
    return await this.sdk.roomState(roomId);
  }

  async getStateEventContent(roomId, type, stateKey) {
    try {
      return await this.sdk.getStateEvent(roomId, type, stateKey);
    } catch {
      return null;
    }
  }

  /** With `via`, a room this person is not in yet is asked for its public summary. Many servers have none. */
  async getRoomName(roomId, via = null) {
    try {
      const data = await this.sdk.getStateEvent(roomId, EVENT_TYPES.ROOM_NAME, '');
      return data?.name || roomId;
    } catch {
      const summary = via && await this.sdk.getRoomSummary(roomId, via).catch(() => null);
      return summary?.name || roomId;
    }
  }

  async getVttState(roomId) {
    try {
      return await this.sdk.getStateEvent(roomId, 'com.vtt.settings', '');
    } catch {
      return null;
    }
  }

  async getInvitedRooms() {
    const filter = JSON.stringify({
      room: { invite_state: { types: [EVENT_TYPES.ROOM_NAME, EVENT_TYPES.ROOM_MEMBER, EVENT_TYPES.JOIN_RULES] }, timeline: { limit: 0 } },
      presence: { types: [] },
      account_data: { types: [] },
    });
    // Bypass the /sync long-poll loop: a one-shot filtered probe lets us
    // surface pending invites on the discovery screen without starting
    // the full sync. Routed through the SDK's HTTP layer for consistency.
    const sdkAny = /** @type {any} */ (this.sdk);
    return this.invitesIn(await sdkAny.http.authedRequest('GET', '/sync', { filter, timeout: 0 }));
  }

  /** This user's membership in a room, or null while the server does not say, as it does not during a join request. */
  async getOwnMembership(roomId) {
    try {
      return (await this.sdk.getStateEvent(roomId, EVENT_TYPES.ROOM_MEMBER, this.userId))?.membership ?? null;
    } catch {
      return null;
    }
  }

  /** The invites in a /sync reply, named for the campaigns page. */
  invitesIn(data) {
    const invites = data?.rooms?.invite || {};
    return Object.entries(invites).map(([roomId, summary]) => {
      const events = summary?.invite_state?.events || [];
      const nameEv = events.find((e) => e.type === EVENT_TYPES.ROOM_NAME);
      const ownMemberEv = events.find((e) => e.type === EVENT_TYPES.ROOM_MEMBER && e.state_key === this.userId);
      const inviterId = ownMemberEv?.sender || null;
      const inviterMemberEv = inviterId
        ? events.find((e) => e.type === EVENT_TYPES.ROOM_MEMBER && e.state_key === inviterId)
        : null;
      const inviterName = inviterMemberEv?.content?.displayname || inviterId;
      const fallbackName = inviterName ? `Invite from ${inviterName}` : roomId;
      return {
        roomId,
        name: nameEv?.content?.name || fallbackName,
        inviter: inviterId,
      };
    });
  }

  async getProfile(userId) {
    return await this.sdk.getProfileInfo(userId);
  }

  async logout() {
    return await this.sdk.logout();
  }

  async sync(since, timeout, filter, signal) {
    const params = {};
    if (since) params.since = since;
    if (timeout != null) params.timeout = String(timeout);
    if (filter) params.filter = filter;
    const sdkAny = /** @type {any} */ (this.sdk);
    return sdkAny.http.authedRequest('GET', '/sync', params, undefined, { abortSignal: signal });
  }

  async createRoom(name, { initialState = [], creationContent = null, invite = [] } = {}) {
    const opts = { name, preset: sdk.Preset.PrivateChat };
    if (initialState.length) opts.initial_state = initialState;
    if (creationContent) opts.creation_content = creationContent;
    if (invite.length) opts.invite = invite;
    const res = await this.sdk.createRoom(opts);
    return res?.room_id;
  }

  async resolveRoomAlias(alias) {
    const res = await this.sdk.getRoomIdForAlias(alias);
    return res?.room_id;
  }

  async getRoomMembers(roomId) {
    const res = await this.sdk.getJoinedRoomMembers(roomId);
    const joined = res?.joined ?? {};
    return Object.entries(joined).map(([userId, info]) => ({
      userId,
      displayname: info?.display_name || userId,
    }));
  }

  async setRoomDisplayName(roomId, displayName) {
    // The SDK types narrow sendStateEvent's eventType to a fixed union
    // that doesn't include 'm.room.member'; cast to any to allow the
    // legitimate per-user member-event write that backs this helper.
    const sdkAny = /** @type {any} */ (this.sdk);
    let existing;
    try {
      existing = await sdkAny.getStateEvent(roomId, EVENT_TYPES.ROOM_MEMBER, this.userId);
    } catch {
      existing = {};
    }
    const body = { ...existing, membership: 'join', displayname: displayName };
    return sdkAny.sendStateEvent(roomId, EVENT_TYPES.ROOM_MEMBER, body, this.userId);
  }

  async upgradeRoom(roomId, newVersion = '11') {
    const res = await this.sdk.upgradeRoom(roomId, newVersion);
    return res?.replacement_room;
  }

  async knockRoom(roomId, reason = '') {
    const via = viaServersFor(roomId);
    const res = await this.sdk.knockRoom(roomId, via.length ? { reason, viaServers: via } : { reason });
    return res?.room_id ?? roomId;
  }

  static _normalizeHs(server) { return hs.normalizeHomeserver(server); }
  static _getHsBase(server) { return hs.homeserverBaseUrl(server); }
  static discoverHomeserver(server) { return hs.discoverHomeserver(server); }
  static getLoginFlows(server) { return hs.getLoginFlows(server); }
  static getSSORedirectURL(server, url) { return hs.getSSORedirectURL(server, url); }
  static register(server, body) { return hs.register(server, body); }
  static requestRegisterEmailToken(server, email, secret, n) { return hs.requestRegisterEmailToken(server, email, secret, n); }
  static registerGuest(server, displayName) { return hs.registerGuest(server, displayName); }
  static login(server, identifier, password) { return hs.login(server, identifier, password); }
  static loginWithToken(server, accessToken) { return hs.loginWithToken(server, accessToken); }
  static loginWithSSOToken(server, token) { return hs.loginWithSSOToken(server, token); }
  static getOidcMetadata(server) { return oidc.getOidcMetadata(server); }
  static beginOidcAuth(opts) { return oidc.beginOidcAuth(opts); }
  static completeOidcAuth(code, state) { return oidc.completeOidcAuth(code, state); }
}
