/**
 * StandaloneApp - orchestrator for the non-widget entry point.
 *
 * Owns DOM wiring, the lifecycle state machine (login → discovery → vtt),
 * and the persisted-session restore path. All heavy lifting lives in
 * sibling modules (auth/room-discovery/session/app-log).
 */

import { MatrixClient } from '../client/MatrixClient.js';
import { VTT_EVENTS } from '../utils/constants.js';
import { removeRecentSession, saveActiveRoom } from './sessionStore.js';
import { createAppLog } from './app-log.js';
import {
  finishSSOLogin,
  startSSOLogin,
  recoverInFlightHomeserver,
  resolveSSOHomeserver,
} from './auth.js';
import { describeAuthError } from './auth-errors.js';
import { finishOidcLogin } from './oidc-login.js';
import { dropAbandonedFlight, hasFlight, parseOidcCallback } from '../client/oidc-helpers.js';
import { loadDiscovery } from './room-discovery.js';
import {
  enterRoom,
  handleCreateRoom,
  handleFactoryReset,
  leaveRoom,
  returnToRoomList,
  startVTT,
} from './session.js';
import { readInviteFromUrl, savePendingInvite } from './pending-invite.js';
import { mountStandaloneShell } from './StandaloneShell.jsx';
import { roomUpgradedHandler } from '../ui/room-upgraded.js';

export class StandaloneApp {
  constructor({
    doc = document,
    win = window,
    history = window.history,
    location = window.location,
    container = document.body,
    matrixClientClass = MatrixClient,
    matrixVTTClient = window.matrixVTTClient,
  } = {}) {
    this.doc = doc;
    this.win = win;
    this.history = history;
    this.location = location;
    this.container = container;
    this.MatrixClient = matrixClientClass;
    this.matrixVTTClient = matrixVTTClient;

    this.auth = null;
    this.currentSession = null;
    this.scanCancelled = false;
    this.inviteAbort = null;
    this.knockedRoom = null;
    this.resolvedHs = null;
    this.appLog = createAppLog(doc, win);

    this._uiBound = false;
    this._disposers = [];
    this.heldErrors = new Map();

    this.leaveRoom = (ev) => leaveRoom(this, { skipConfirm: Boolean(ev?.detail?.skipConfirm) });
    this.returnToRoomList = () => returnToRoomList(this);
  }

  async bootstrap() {
    this.bindUI();

    // Parked before the shell mounts: the shell's restore effect reads
    // the pending invite on its first render.
    const { invite, error: inviteError } = readInviteFromUrl(this.location);
    if (invite) {
      savePendingInvite(invite);
      this.history.replaceState({}, '', this.location.pathname);
    }

    mountStandaloneShell(this.container, this);

    if (inviteError) this.setLoginError(inviteError);

    // A code in the URL is a one-use secret: clear it from the address bar
    // whether or not this tab can use it. Only the tab that started the
    // sign-in holds the state to finish it.
    const oidcCallback = parseOidcCallback(this.location.search);
    if (oidcCallback) {
      this.history.replaceState({}, '', this.location.pathname);
      if (hasFlight()) {
        await finishOidcLogin(this, oidcCallback);
      } else {
        this.setLoginError('Finish signing in in the tab that started it. You can close this one.');
      }
      return;
    }
    dropAbandonedFlight();

    const urlParams = new URLSearchParams(this.location.search);
    const loginToken = urlParams.get('loginToken');
    const ssoHs = urlParams.get('hs');

    if (loginToken) {
      this.history.replaceState({}, '', this.location.pathname);
      // Trust only the homeserver we stashed in sessionStorage before
      // the redirect; the URL `?hs=` parameter is attacker-controllable
      // and is accepted only when it matches the stashed value.
      const recoveredHs = resolveSSOHomeserver(ssoHs, recoverInFlightHomeserver());
      if (recoveredHs) {
        await finishSSOLogin(this, recoveredHs, loginToken);
        return;
      }
      this.showScreen('login');
      this.setLoginError(
        'Could not finish single sign-on: the server address wasn\'t saved before the redirect. Please sign in again.',
      );
      return;
    }
  }

  // Auth restore is now handled by StandaloneShell's useEffect
  async restoreSession() {}

  showScreen(_name) {
    // Overridden by StandaloneShell at mount time.
  }

  completeLogin(_auth) {
    // Overridden by StandaloneShell at mount time.
  }

  setLoginError(_msg) {
    // Overridden by StandaloneShell at mount time.
  }

  /** `detail` is the server's own text, folded away under the message. */
  setError(elId, msg, detail = '') {
    const el = this.doc.getElementById(elId);
    if (!el) {
      // Callers often switch screens and set the error in the same
      // breath, before the Preact screen (and its error element) has
      // mounted. loadDiscovery shows the held message.
      this.heldErrors.set(elId, { msg, detail });
      return;
    }
    el.textContent = msg;
    if (detail) {
      const summary = this.doc.createElement('summary');
      summary.textContent = 'Details';
      const details = this.doc.createElement('details');
      details.append(summary, detail);
      el.append(details);
    }
    el.classList.toggle('visible', !!msg);
    if (msg) el.scrollIntoView?.({ block: 'nearest' });
  }

  takeHeldError(elId) {
    const held = this.heldErrors.get(elId) ?? { msg: '', detail: '' };
    this.heldErrors.delete(elId);
    return held;
  }

  bindUI() {
    if (this._uiBound) return;
    this._uiBound = true;

    const on = (target, type, handler) => {
      target?.addEventListener(type, handler);
      this._disposers.push(() => target?.removeEventListener(type, handler));
    };

    on(this.win, VTT_EVENTS.LEAVE_ROOM, this.leaveRoom);
    on(this.win, VTT_EVENTS.RETURN_TO_ROOMS, this.returnToRoomList);
    on(this.win, VTT_EVENTS.ROOM_UPGRADED, roomUpgradedHandler(
      () => this.container,
      {
        hint: 'This campaign moved to a new room.',
        actionLabel: 'Open the new room',
        onAction: (roomId) => {
          saveActiveRoom({ roomId, roomName: this.currentSession?.roomName ?? '' });
          this.win.location.reload();
        },
      },
    ));

    const onDeleteSession = async () => {
      try { await this.matrixVTTClient?.state?.awaitQueueDrain?.(5000); } catch { /* ignore */ }
      this.matrixVTTClient?.destroy();
      if (this.currentSession) {
        removeRecentSession(this.currentSession.userId, this.currentSession.roomId);
      }
      this.currentSession = null;
      this.showScreen('discovery');
    };
    on(this.win, VTT_EVENTS.DELETE_SESSION, onDeleteSession);
  }

  destroy() {
    for (const dispose of this._disposers) {
      try { dispose(); } catch { /* ignore */ }
    }
    this._disposers = [];
    this._uiBound = false;
    this.heldErrors.clear();
  }

  loadDiscovery() { return loadDiscovery(this); }
  enterRoom(roomId, name, forceWizard = false) { return enterRoom(this, roomId, name, forceWizard); }
  startVTT(session, forceWizard = false) { return startVTT(this, session, forceWizard); }
  handleCreateRoom() { return handleCreateRoom(this); }
  handleFactoryReset() { return handleFactoryReset(this); }
  startSSOLogin() { return startSSOLogin(this); }
  getAuthErrorMessage(err, opts) { return describeAuthError(err, opts); }
}

export function bootstrapStandaloneApp(options = {}) {
  const app = new StandaloneApp(options);
  app.bootstrap();
  return app;
}
