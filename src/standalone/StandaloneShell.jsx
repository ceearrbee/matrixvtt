
import { h, render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { AuthScreen } from './AuthScreen.jsx';
import { DiscoveryScreen } from './DiscoveryScreen.jsx';
import { KnockWaiting } from './KnockWaiting.jsx';
import { saveAuthSession, loadAuthSession, loadActiveRoom } from './sessionStore.js';
import { ErrorBoundary } from '../ui/ErrorBoundary.jsx';
import { closeAllModals } from '../utils/modal-helpers.js';
import { getAccessibilitySettings, setAccessibilitySetting } from '../ui/settings-helpers.js';
import { docsHref } from '../utils/docs-link.js';
import { consumePendingInvite, loadPendingInvite } from './pending-invite.js';
import { activateTokenRefresher } from '../client/token-refresh.js';
import { activateOidcSession, endOidcSession } from './oidc-login.js';
import { clearLocalSession } from './local-session.js';

const TAGLINE = 'A virtual tabletop that runs in your browser, with no download and no server. A free Matrix account is all you need.';

// A user needing a different theme or reduced motion must not have to
// get through login and discovery first; the in-app panel writes the
// same vtt:accessibility contract these controls do.
function SidebarA11yControls() {
  const [settings, setSettings] = useState(getAccessibilitySettings());
  const set = (key, value) => {
    setAccessibilitySetting(key, value);
    setSettings({ ...settings, [key]: value });
  };
  return h('div', { class: 'sidebar-a11y', role: 'group', 'aria-label': 'Display preferences' }, [
    h('label', { for: 'sidebar-theme' }, 'Theme'),
    h('select', {
      id: 'sidebar-theme', class: 'form-select', value: settings.theme,
      onChange: (e) => set('theme', e.target.value),
    }, [
      h('option', { value: 'auto' }, 'Auto (follow system)'),
      h('option', { value: 'dark' }, 'Dark'),
      h('option', { value: 'light' }, 'Light'),
      h('option', { value: 'high-contrast' }, 'High contrast'),
      h('option', { value: 'nondescript' }, 'Nondescript'),
    ]),
    h('label', { class: 'sidebar-a11y__toggle' }, [
      h('input', {
        type: 'checkbox', id: 'sidebar-reduced-motion', checked: settings.reduced_motion,
        onChange: () => set('reduced_motion', !settings.reduced_motion),
      }),
      ' Reduced motion',
    ]),
  ]);
}

function TroubleSigningIn({ onFactoryReset }) {
  return h('details', { class: 'sidebar-epilogue' }, [
    h('summary', null, 'Trouble signing in?'),
    h('p', null, 'This clears what MatrixVTT saved in this browser, including any saved sign-in. Your campaigns stay in their rooms.'),
    h('button', {
      type: 'button',
      id: 'factory-reset-btn',
      class: 'standalone-side-btn standalone-side-btn--danger',
      onClick: onFactoryReset,
    }, 'Clear this browser'),
  ]);
}

function StandaloneSidebar({ screen, onSignOut, onFactoryReset }) {
  const baseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  return h('aside', { class: 'standalone-sidebar', 'aria-label': 'MatrixVTT navigation' }, [
    h('div', { class: 'standalone-brand' }, [
      h('img', {
        src: `${baseUrl}icon.svg`,
        alt: '',
        'aria-hidden': 'true',
        class: 'standalone-logo',
      }),
      h('h1', { class: 'standalone-title' }, 'MatrixVTT'),
      h('p', { class: 'standalone-tagline' }, TAGLINE),
    ]),
    screen === 'discovery' && h('div', { class: 'standalone-sidebar-actions' }, [
      h('button', {
        type: 'button',
        id: 'signout-btn',
        class: 'standalone-side-btn',
        onClick: onSignOut,
      }, 'Sign out'),
      h(TroubleSigningIn, { onFactoryReset }),
    ]),
    screen === 'login' && h(TroubleSigningIn, { onFactoryReset }),
    screen === 'login' && h('details', { class: 'sidebar-epilogue' }, [
      h('summary', null, 'How is my data stored?'),
      h('p', null,
        'Each campaign is kept in a Matrix room on the server you sign in to. This site has no database of its own and never sees your password.'),
    ]),
    h(SidebarA11yControls, null),
    h('nav', { class: 'standalone-sidenav', 'aria-label': 'Reference links' }, [
      h('a', {
        href: docsHref(),
        target: '_blank',
        rel: 'noopener',
      }, 'Documentation'),
      h('a', {
        href: 'https://github.com/ceearrbee/matrixvtt',
        target: '_blank',
        rel: 'noopener',
      }, 'Source code'),
    ]),
  ]);
}

export function StandaloneShell({ app }) {
  const [screen, setScreen] = useState('loading');
  const [auth, setAuth] = useState(null);
  const [loginError, setLoginError] = useState('');
  const [storageNotice, setStorageNotice] = useState('');

  // Wire up app-level screen changes.
  app.showScreen = (name) => {
    setScreen((currentScreen) => {
      if (currentScreen !== name) {
        closeAllModals();
        if (name === 'discovery') setTimeout(() => app.loadDiscovery(), 0);
      }
      return name;
    });
  };

  // Login hooks for code that runs outside the component tree (the SSO
  // callback in bootstrap.js / auth.js). completeLogin is the same path
  // AuthScreen's form submit takes; setLoginError renders inside
  // AuthScreen, which only exists when the login screen is showing.
  app.setLoginError = setLoginError;
  app.resetAuth = () => setAuth(null);

  useEffect(() => {
    // Initial bootstrap
    const savedAuth = loadAuthSession();
    if (!savedAuth?.homeserver || !savedAuth?.accessToken || !savedAuth?.userId) {
      app.showScreen('login');
      return;
    }

    activateOidcSession(app, savedAuth);
    const client = new app.MatrixClient({
      homeserver: savedAuth.homeserver,
      accessToken: savedAuth.accessToken,
      userId: savedAuth.userId,
    });
    const authObj = {
      homeserver: savedAuth.homeserver,
      accessToken: savedAuth.accessToken,
      userId: savedAuth.userId,
      displayName: savedAuth.displayName || savedAuth.userId,
      oidc: savedAuth.oidc,
      guest: savedAuth.guest,
      client,
    };
    setAuth(authObj);
    app.auth = authObj;

    // An invite link the player just opened outranks whatever room they
    // were last in.
    if (loadPendingInvite()) {
      app.showScreen('discovery');
      consumePendingInvite(app);
      return;
    }

    const activeRoom = loadActiveRoom();
    if (activeRoom?.roomId) {
      app.enterRoom(activeRoom.roomId, activeRoom.roomName);
    } else {
      app.showScreen('discovery');
    }
  }, []);

  const onLogin = (newAuth) => {
    // A password, SSO or guest login must not inherit an earlier OIDC refresher.
    if (!newAuth.oidc) activateTokenRefresher(null);
    setAuth(newAuth);
    app.auth = newAuth;
    const persisted = saveAuthSession(newAuth);
    setStorageNotice(persisted
      ? ''
      : 'This browser is blocking storage (private browsing?), so you will need to sign in again next time.');
    setLoginError('');
    app.showScreen('discovery');
    consumePendingInvite(app);
  };
  app.completeLogin = onLogin;

  const onSignOut = async () => {
    if (auth?.client) await auth.client.logout().catch(() => {});
    if (auth?.oidc) await endOidcSession(auth.oidc);
    await clearLocalSession(app);
    setScreen('login');
  };

  const onFactoryReset = () => {
    app.handleFactoryReset?.();
  };

  if (screen === 'vtt') {
    return h('div', { id: 'screen-vtt', class: 'screen active' }, [
      h('div', { id: 'app' }, [
        h('div', { class: 'vtt-loading' }, [
          h('div', { class: 'loading-spinner' }),
          h('p', null, 'Connecting…'),
          h('div', { class: 'vtt-loading__bar', 'aria-hidden': 'true' },
            h('div', { class: 'vtt-loading__bar-fill' })),
        ]),
      ]),
    ]);
  }

  return h('div', { class: 'standalone-shell' }, [
    h(StandaloneSidebar, { screen, onSignOut, onFactoryReset }),
    h('main', { id: 'standalone-main', class: 'standalone-main', tabindex: -1 }, [
      screen === 'login' && h(AuthScreen, { app, onLogin, externalError: loginError, invited: !!loadPendingInvite() }),
      screen === 'discovery' && storageNotice && h('div', {
        id: 'storage-notice', class: 'auth-hint', role: 'status',
      }, [
        storageNotice, ' ',
        h('button', {
          type: 'button', class: 'auth-hint__retry',
          onClick: () => setStorageNotice(''),
        }, 'Dismiss'),
      ]),
      screen === 'discovery' && h(DiscoveryScreen, { app }),
      screen === 'knock-wait' && app.knockedRoom && h(KnockWaiting, { app, knock: app.knockedRoom }),
      screen === 'loading' && h('div', { class: 'vtt-loading' }, [
        h('div', { class: 'loading-spinner' }),
        h('p', null, 'Restoring session…'),
        h('div', { class: 'vtt-loading__bar', 'aria-hidden': 'true' },
          h('div', { class: 'vtt-loading__bar-fill' })),
      ]),
    ]),
  ]);
}

export function mountStandaloneShell(container, app) {
  // The container ships a static pre-hydration loading shell; Preact
  // diffs against existing children, so clear it before mounting.
  container.replaceChildren();
  render(h(ErrorBoundary, null, h(StandaloneShell, { app })), container);
}
