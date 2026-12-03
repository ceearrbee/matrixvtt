/**
 * Standalone login screen.
 *
 * Handles homeserver discovery, login with password/token, and SSO.
 */

import { h } from 'preact';
import { useState, useRef, useEffect } from 'preact/hooks';
import { homeserverForLogin, loginErrorWithServer, DEFAULT_HOMESERVER } from './auth.js';
import { loginRetryAfterMs } from './auth-errors.js';
import { RegisterPanel } from './RegisterPanel.jsx';
import { probeRegistrationSupport } from './registration-flow.js';
import { FEEDBACK_MATRIX, matrixUrl } from '../utils/feedback-contacts.js';
import { ELEMENT_REGISTER_URL } from './register-links.js';
import { startOidcLogin } from './oidc-login.js';
import { GuestJoin } from './GuestJoin.jsx';

export function AuthScreen({ app, onLogin, externalError = '', invited = false }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [ssoVisible, setSsoVisible] = useState(false);
  const [passwordDisabled, setPasswordDisabled] = useState(false);
  const [probeFailed, setProbeFailed] = useState(false);
  const [registerSupport, setRegisterSupport] = useState('unknown');
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [showRegister, setShowRegister] = useState(false);
  const [registerHs, setRegisterHs] = useState(DEFAULT_HOMESERVER);
  const [activeHs, setActiveHs] = useState(DEFAULT_HOMESERVER);
  // The server and its metadata travel together, so a button never pairs
  // one server's metadata with another server's address.
  const [oidcServer, setOidcServer] = useState(null);

  // A server with OIDC signs people in and up on its own page, so the
  // password fields give way to two buttons.
  const oidc = oidcServer !== null;
  const ssoOnly = oidc || (ssoVisible && passwordDisabled);

  const hsUrlRef = useRef(null);
  const usernameRef = useRef(null);
  const passwordRef = useRef(null);
  const accessTokenRef = useRef(null);
  const retryTimerRef = useRef(null);
  const advancedRef = useRef(null);
  const probedTargetRef = useRef(null);
  const probeSeqRef = useRef(0);

  const syncActiveHs = (usernameOverride) => {
    const hsRaw = hsUrlRef.current?.value || DEFAULT_HOMESERVER;
    const user = usernameOverride ?? usernameRef.current?.value ?? '';
    const target = homeserverForLogin(hsRaw, user);
    if (target) setActiveHs(target);
    return target;
  };

  const updateLoginFlows = async (overrideTarget) => {
    const target = typeof overrideTarget === 'string'
      ? overrideTarget
      : syncActiveHs();
    if (!target) return;
    // A slower probe for an earlier server must not overwrite a newer one.
    probeSeqRef.current += 1;
    const seq = probeSeqRef.current;
    const stale = () => seq !== probeSeqRef.current;
    setOidcServer(null);
    try {
      const resolved = await app.MatrixClient.discoverHomeserver(target);
      if (stale()) return;
      const flows = await app.MatrixClient.getLoginFlows(resolved);
      if (stale()) return;
      const hasSSO = flows.some((f) => f.type === 'm.login.sso');
      const hasPassword = flows.some((f) => f.type === 'm.login.password');
      app.resolvedHs = resolved;
      app.resolvedHsSource = target;
      probedTargetRef.current = target;
      setSsoVisible(hasSSO);
      setPasswordDisabled(!hasPassword);
      setProbeFailed(false);
      const meta = await Promise.resolve(app.MatrixClient.getOidcMetadata?.(resolved)).catch(() => null);
      if (stale()) return;
      setOidcServer(meta ? { homeserver: resolved, metadata: meta } : null);
      const support = meta ? 'supported' : await probeRegistrationSupport(app.MatrixClient, resolved);
      if (stale()) return;
      setRegisterSupport(support);
    } catch {
      if (stale()) return;
      // The password form and any SSO button found earlier stay usable.
      app.resolvedHs = null;
      app.resolvedHsSource = null;
      probedTargetRef.current = null;
      setPasswordDisabled(false);
      setProbeFailed(true);
      setRegisterSupport('unknown');
    }
  };

  // The field is prefilled with the default and most users never edit
  // it, so the probe must run on mount or SSO users see no SSO button.
  useEffect(() => {
    updateLoginFlows();
    return () => clearInterval(retryTimerRef.current);
  }, []);

  const startRetryCountdown = (waitMs) => {
    clearInterval(retryTimerRef.current);
    setRetrySeconds(Math.ceil(waitMs / 1000));
    retryTimerRef.current = setInterval(() => {
      setRetrySeconds((s) => {
        if (s <= 1) {
          clearInterval(retryTimerRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    app.setLoginError?.('');

    const hsRaw = hsUrlRef.current.value;
    const username = usernameRef.current.value.trim();
    const password = passwordRef.current.value;
    const token = accessTokenRef.current.value.trim();

    const hs = homeserverForLogin(hsRaw, username);
    if (!hs) return setError('Server address is required.');
    if (!/^https?:\/\//i.test(hs)) {
      return setError('Server address must use https:// (or http:// for local servers).');
    }
    if (!token && ssoOnly) {
      return setError(oidc
        ? 'Paste an access token, or use Sign in.'
        : 'Paste an access token, or use Sign in with SSO.');
    }
    if (!token) {
      if (!username) return setError('Username is required.');
      if (!password) return setError('Password is required.');
    }

    setLoading(true);
    try {
      const probedThisServer = app.resolvedHs && probedTargetRef.current === hs;
      const resolvedHs = probedThisServer ? app.resolvedHs : await app.MatrixClient.discoverHomeserver(hs);
      const authResult = token
        ? await app.MatrixClient.loginWithToken(resolvedHs, token)
        : await app.MatrixClient.login(resolvedHs, username, password);

      const client = new app.MatrixClient({
        homeserver: resolvedHs,
        accessToken: authResult.access_token,
        userId: authResult.user_id,
      });
      const profile = await client.getProfile(authResult.user_id).catch(() => ({}));
      
      const auth = {
        homeserver: resolvedHs,
        accessToken: authResult.access_token,
        userId: authResult.user_id,
        displayName: profile.displayname || authResult.user_id,
        client,
      };
      onLogin(auth);
    } catch (err) {
      const message = app.getAuthErrorMessage?.(err, { context: 'login' }) || err.message;
      setError(loginErrorWithServer(message, err, username, hs));
      const wait = loginRetryAfterMs(err);
      if (wait > 0) startRetryCountdown(wait);
    } finally {
      setLoading(false);
    }
  };

  const handleSSO = async () => {
    app.setLoginError?.('');
    setError('');
    const hsRaw = hsUrlRef.current.value;
    const username = usernameRef.current.value.trim();
    const target = homeserverForLogin(hsRaw, username);
    if (!target) return setError('Server address is required.');
    if (!/^https?:\/\//i.test(target)) {
      return setError('Server address must use https:// (or http:// for local servers).');
    }
    if (target !== probedTargetRef.current || !app.resolvedHs) {
      try {
        const resolved = await app.MatrixClient.discoverHomeserver(target);
        app.resolvedHs = resolved;
        app.resolvedHsSource = target;
        probedTargetRef.current = target;
      } catch {
        app.resolvedHs = target;
        app.resolvedHsSource = target;
        probedTargetRef.current = target;
      }
    }
    // startSSOLogin reads app.resolvedHs / #hs-url / #username itself; don't pass hs.
    app.startSSOLogin();
  };

  const handleOidc = async (create) => {
    app.setLoginError?.('');
    setError('');
    setLoading(true);
    try {
      await startOidcLogin(app, { ...oidcServer, create });
    } finally {
      setLoading(false);
    }
  };

  if (showRegister) {
    return h(RegisterPanel, {
      app,
      onLogin,
      initialHs: registerHs,
      onBack: () => setShowRegister(false),
    });
  }

  const registerUnsupported = !oidc && registerSupport === 'unsupported';
  const activeHost = String(activeHs || DEFAULT_HOMESERVER).replace(/^https?:\/\//i, '').replace(/\/+$/, '');

  return h('div', { class: 'auth-card' }, [
    invited && h('div', { id: 'invite-banner', class: 'auth-hint auth-hint--invite', role: 'status' }, [
      h('strong', null, 'You have been invited to a MatrixVTT campaign.'),
      ' Sign in with your Matrix account. The GM may need to approve you first, and once they do you are in. No account? Use Create account below.',
    ]),
    h('h2', { class: 'auth-heading' }, invited ? 'Sign in to join the campaign' : 'Sign in or create a free account'),
    h('form', { id: 'login-form', onSubmit: handleSubmit, novalidate: true }, [
      // Hidden, not removed: the SSO and server-switch paths read both refs.
      h('div', { hidden: ssoOnly }, [
        h('label', { for: 'username' }, 'Username'),
        h('input', {
          id: 'username', class: 'form-input', type: 'text',
          placeholder: '@you:matrix.org', required: true,
          autocomplete: 'username', ref: usernameRef,
          disabled: passwordDisabled,
          onInput: (e) => syncActiveHs(e.target.value),
          onBlur: (e) => {
            const target = syncActiveHs(e.target.value);
            if (target && target !== probedTargetRef.current) updateLoginFlows(target);
          },
        }),
      ]),
      h('div', { id: 'login-server-hint', class: 'settings-hint' }, [
        `Server: ${activeHost} `,
        h('button', {
          type: 'button',
          class: 'auth-hint__retry',
          id: 'change-server-btn',
          onClick: () => {
            if (advancedRef.current) advancedRef.current.open = true;
            hsUrlRef.current?.focus();
          },
        }, 'Change server'),
      ]),

      h('div', { hidden: ssoOnly }, [
        h('label', { for: 'password' }, 'Password'),
        h('input', {
          id: 'password', class: 'form-input', type: 'password',
          autocomplete: 'current-password', ref: passwordRef,
          disabled: passwordDisabled
        }),
      ]),

      ssoOnly && h('p', { id: 'sso-only-hint', class: 'auth-hint', role: 'status' },
        oidc
          ? `You sign in or create your account on ${activeHost}'s own page, then come back here.`
          : 'This server uses single sign-on. You sign in on its own page.'),

      probeFailed && h('div', { id: 'probe-failed-hint', class: 'auth-hint', role: 'status' }, [
        'Couldn\'t check this server\'s sign-in methods. ',
        h('button', { type: 'button', class: 'auth-hint__retry', onClick: updateLoginFlows }, 'Retry'),
      ]),

      !ssoOnly && h('button', { type: 'submit', class: 'dbt btn-primary', disabled: loading || retrySeconds > 0 },
        retrySeconds > 0 ? `Try again in ${retrySeconds}s` : (loading ? 'Signing in…' : 'Sign in')
      ),
      oidc && h('button', {
        type: 'button', class: 'dbt btn-primary', id: 'oidc-signin-btn', disabled: loading,
        onClick: () => handleOidc(false),
      }, loading ? 'Opening sign-in…' : 'Sign in'),
      ssoVisible && !oidc && h('button', {
        type: 'button', class: ssoOnly ? 'dbt btn-primary' : 'btn-secondary', id: 'sso-btn', onClick: handleSSO,
      }, 'Sign in with SSO'),
      (error || externalError) && h('div', { id: 'login-error', class: 'auth-error visible', role: 'alert' }, error || externalError),

      registerUnsupported
        ? h('p', { id: 'register-unsupported-hint', class: 'auth-hint', role: 'status' }, [
            'No account? This server signs people up on its own site, so ',
            h('a', { href: ELEMENT_REGISTER_URL, target: '_blank', rel: 'noopener noreferrer' }, 'create one at element.io'),
            ' (it cannot be done from here), then sign in.',
          ])
        : h('button', {
            type: 'button', class: invited || ssoOnly ? 'btn-secondary' : 'dbt btn-primary', id: 'show-register-btn',
            disabled: oidc && loading,
            onClick: () => {
              if (oidc) return handleOidc(true);
              setRegisterHs(hsUrlRef.current?.value.trim() || DEFAULT_HOMESERVER);
              setShowRegister(true);
            },
          }, 'Create account'),

      h('details', { class: 'auth-advanced', ref: advancedRef }, [
        h('summary', null, 'Advanced'),
        h('label', { for: 'hs-url' }, 'Server address'),
        h('input', {
          id: 'hs-url', class: 'form-input', type: 'url',
          defaultValue: DEFAULT_HOMESERVER, required: true,
          autocomplete: 'url',
          'aria-describedby': registerUnsupported ? 'hs-help register-unsupported-hint' : 'hs-help',
          ref: hsUrlRef, onChange: updateLoginFlows
        }),
        h('small', { id: 'hs-help', class: 'settings-hint' },
          'The server your account lives on. A username like @you:example.org picks its server by itself.'),
        h('label', { for: 'access-token' }, 'Access token (instead of a password)'),
        h('input', {
          id: 'access-token', class: 'form-input', type: 'password',
          placeholder: 'syt_…', autocomplete: 'off', ref: accessTokenRef
        }),
        ssoOnly && h('button', { type: 'submit', class: 'dbt', disabled: loading },
          loading ? 'Signing in…' : 'Sign in with token'),
      ]),
    ]),
    invited && h(GuestJoin, { app }),
    h('p', { class: 'auth-beta-notice' }, [
      'Beta. Bugs and ideas: ',
      h('a', { href: matrixUrl(), target: '_blank', rel: 'noopener noreferrer' }, FEEDBACK_MATRIX),
      '.',
    ]),
  ]);
}
