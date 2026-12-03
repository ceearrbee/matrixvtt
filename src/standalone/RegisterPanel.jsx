/**
 * RegisterPanel - in-app Matrix account creation over UIA.
 *
 * The flow machine lives in registration-flow.js; this panel drives
 * the HTTP rounds through app.MatrixClient.register so the e2e fake
 * can stand in for a homeserver. The recaptcha stage runs in the
 * homeserver's fallback page in a popup (captcha-popup.js), so the
 * Google scripts never load under the static-site CSP. Servers whose
 * every flow needs another stage (phone number, single sign-on) get
 * the element.io exit instead.
 */

import { h } from 'preact';
import { useState, useRef, useEffect } from 'preact/hooks';
import { describeAuthError } from './auth-errors.js';
import {
  beginFlow, nextStage, applyUiaUpdate, termsPolicies, authDictFor,
} from './registration-flow.js';
import { waitForCaptcha } from './captcha-popup.js';
import { ELEMENT_REGISTER_URL } from './register-links.js';
import { Field } from '../ui/form-kit/Field.jsx';
import { FormFooter } from '../ui/form-kit/FormFooter.jsx';

const input = (type, ref, extra = {}) => (attrs) => h('input', { ...attrs, type, ref, ...extra });

function makeClientSecret() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `mxvtt-${Date.now().toString(36)}`;
}

export function RegisterPanel({ app, onLogin, onBack, initialHs = 'https://matrix.org' }) {
  const [flow, setFlow] = useState(null);
  const [probing, setProbing] = useState(true);
  const [probeError, setProbeError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [emailWait, setEmailWait] = useState(false);
  const [captchaWait, setCaptchaWait] = useState(false);

  const hsRef = useRef(app.resolvedHs || initialHs);
  const usernameRef = useRef(null);
  const passwordRef = useRef(null);
  const tokenRef = useRef(null);
  const emailRef = useRef(null);
  const termsRef = useRef(null);
  const flowRef = useRef(null);
  const credsRef = useRef({ username: '', password: '', token: '', email: '' });
  const sidRef = useRef(null);
  const captchaPassedRef = useRef(false);
  const secretRef = useRef(makeClientSecret());
  const attemptRef = useRef(0);

  useEffect(() => {
    (async () => {
      try {
        const hs = app.resolvedHs || (await app.MatrixClient.discoverHomeserver(initialHs));
        hsRef.current = hs;
        const res = await app.MatrixClient.register(hs, {});
        if (res.done) {
          setProbeError('This server answered the probe unexpectedly. Sign up in another client.');
        } else {
          const f = beginFlow(res.uia);
          flowRef.current = f;
          setFlow(f);
        }
      } catch (err) {
        setProbeError(describeAuthError(err, { context: 'register' }));
      } finally {
        setProbing(false);
      }
    })();
  }, []);

  const finish = async (credentials) => {
    const { username, password } = credsRef.current;
    let creds = credentials;
    if (!creds?.access_token) {
      creds = await app.MatrixClient.login(hsRef.current, username, password);
    }
    const client = new app.MatrixClient({
      homeserver: hsRef.current,
      accessToken: creds.access_token,
      userId: creds.user_id,
    });
    const profile = await client.getProfile(creds.user_id).catch(() => ({}));
    onLogin({
      homeserver: hsRef.current,
      accessToken: creds.access_token,
      userId: creds.user_id,
      displayName: profile.displayname || creds.user_id,
      client,
    });
  };

  const runStages = async () => {
    setError('');
    setBusy(true);
    try {
      let f = flowRef.current;
      const { username, password, token, email } = credsRef.current;
      const body = { username, password, initial_device_display_name: 'MatrixVTT' };
      for (;;) {
        const stage = nextStage(f);
        if (stage === 'm.login.email.identity' && !sidRef.current) {
          attemptRef.current += 1;
          const { sid } = await app.MatrixClient.requestRegisterEmailToken(
            hsRef.current, email, secretRef.current, attemptRef.current);
          sidRef.current = sid;
          setEmailWait(true);
          return;
        }
        if (stage === 'm.login.recaptcha' && !captchaPassedRef.current) {
          setCaptchaWait(true);
          return;
        }
        const extras = { token, sid: sidRef.current, clientSecret: secretRef.current };
        const res = await app.MatrixClient.register(
          hsRef.current,
          stage ? { ...body, auth: authDictFor(stage, f, extras) } : body,
        );
        if (res.done) {
          await finish(res.credentials);
          return;
        }
        const updated = applyUiaUpdate(f, res.uia);
        flowRef.current = updated;
        setFlow(updated);
        if (stage && !updated.completed.includes(stage)) {
          if (stage === 'm.login.email.identity') {
            setError('Email not verified yet. Click the link in the email, then continue.');
          } else if (stage === 'm.login.recaptcha') {
            captchaPassedRef.current = false;
            setCaptchaWait(true);
            setError('The server did not accept the verification. Press Verify to try again.');
          } else if (stage === 'm.login.registration_token') {
            setError('That invite code was not accepted.');
          } else {
            setError('The server rejected this step. Try again.');
          }
          return;
        }
        f = updated;
      }
    } catch (err) {
      setError(describeAuthError(err, { context: 'register' }));
    } finally {
      setBusy(false);
    }
  };

  const stages = flow?.stages ?? [];
  const needsToken = stages.includes('m.login.registration_token');
  const needsEmail = stages.includes('m.login.email.identity');
  const needsTerms = stages.includes('m.login.terms');
  const policies = needsTerms ? termsPolicies(flow.params) : [];

  const submit = (e) => {
    e.preventDefault();
    const username = usernameRef.current?.value.trim() ?? '';
    const password = passwordRef.current?.value ?? '';
    const token = tokenRef.current?.value.trim() ?? '';
    const email = emailRef.current?.value.trim() ?? '';
    if (!username) return setError('Username is required.');
    if (!password) return setError('Password is required.');
    if (needsToken && !token) return setError('Enter the invite code from your server.');
    if (needsEmail && !email) return setError('Email address is required.');
    if (needsTerms && !termsRef.current?.checked) return setError('Accept the terms to continue.');
    credsRef.current = { username, password, token, email };
    runStages();
  };

  const verifyCaptcha = async () => {
    setError('');
    setBusy(true);
    try {
      await waitForCaptcha({ homeserver: hsRef.current, session: flowRef.current.session });
    } catch (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    captchaPassedRef.current = true;
    setCaptchaWait(false);
    await runStages();
  };

  const resendEmail = async () => {
    setError('');
    attemptRef.current += 1;
    try {
      const { sid } = await app.MatrixClient.requestRegisterEmailToken(
        hsRef.current, credsRef.current.email, secretRef.current, attemptRef.current);
      sidRef.current = sid;
    } catch (err) {
      setError(describeAuthError(err, { context: 'register' }));
    }
  };

  const backButton = h('button', {
    type: 'button', class: 'dbt', id: 'register-back', onClick: onBack,
  }, '← Back to sign in');

  if (probing) {
    return h('div', { class: 'auth-card' }, [
      h('h2', { class: 'auth-heading' }, 'Create an account'),
      h('p', { class: 'auth-intro', role: 'status' }, 'Checking this server\'s sign-up requirements…'),
      backButton,
    ]);
  }

  const elementLink = h('p', null, [
    h('a', {
      href: ELEMENT_REGISTER_URL, target: '_blank', rel: 'noopener noreferrer',
    }, 'Create the account at element.io →'),
  ]);

  if (probeError) {
    return h('div', { class: 'auth-card' }, [
      h('h2', { class: 'auth-heading' }, 'Create an account'),
      h('div', { class: 'auth-error visible', role: 'alert' }, probeError),
      elementLink,
      backButton,
    ]);
  }

  if (flow && !flow.supported) {
    return h('div', { class: 'auth-card' }, [
      h('h2', { class: 'auth-heading' }, 'Create an account'),
      h('p', { class: 'auth-intro' },
        'This server requires a sign-up step this app cannot run, such as a phone number or single sign-on. Sign up in another client, then come back and sign in.'),
      elementLink,
      backButton,
    ]);
  }

  if (captchaWait) {
    return h('div', { class: 'auth-card' }, [
      h('h2', { class: 'auth-heading' }, 'Verify you are human'),
      h('div', { id: 'register-captcha' }, [
        h('p', { class: 'auth-intro' },
          'This server asks for a quick check. Press Verify to open it in a new window, finish it there, and this page continues on its own.'),
        error && h('div', { class: 'auth-error visible', role: 'alert' }, error),
        h('p', null, h('button', {
          type: 'button', class: 'dbt btn-primary', id: 'register-captcha-verify',
          disabled: busy, onClick: verifyCaptcha,
        }, busy ? 'Waiting for the new window…' : 'Verify')),
        h('p', null, h('button', {
          type: 'button', class: 'dbt', id: 'register-back', onClick: onBack,
        }, '← Back to sign in')),
      ]),
    ]);
  }

  if (emailWait) {
    return h('div', { class: 'auth-card' }, [
      h('h2', { class: 'auth-heading' }, 'Check your email'),
      h('form', {
        id: 'register-email-form', novalidate: true,
        onSubmit: (e) => { e.preventDefault(); runStages(); },
      }, [
        h('p', { class: 'auth-intro' },
          `We sent a verification link to ${credsRef.current.email}. Click it, then continue here.`),
        error && h('div', { class: 'auth-error visible', role: 'alert' }, error),
        h('p', null, h('button', {
          type: 'button', class: 'dbt', disabled: busy, onClick: resendEmail,
        }, 'Resend email')),
        h(FormFooter, {
          submitLabel: 'I\'ve verified, continue', onCancel: onBack, busy, cancelId: 'register-back',
        }),
      ]),
    ]);
  }

  return h('div', { class: 'auth-card' }, [
    h('h2', { class: 'auth-heading' }, 'Create an account'),
    h('p', { class: 'auth-intro' }, `New account on ${hsRef.current.replace(/^https?:\/\//, '')}.`),
    h('form', { id: 'register-form', onSubmit: submit, novalidate: true }, [
      h(Field, { id: 'register-username', label: 'Username', required: true },
        input('text', usernameRef, { autocomplete: 'username' })),
      h(Field, { id: 'register-password', label: 'Password', required: true },
        input('password', passwordRef, { autocomplete: 'new-password' })),
      needsEmail && h(Field, { id: 'register-email', label: 'Email address', required: true },
        input('email', emailRef, { autocomplete: 'email' })),
      needsToken && h(Field, {
        id: 'register-token', label: 'Invite code from your server', required: true,
        help: 'Ask the server admin for this code.',
      }, input('text', tokenRef, { autocomplete: 'off' })),
      needsTerms && h('div', { class: 'register-terms' }, [
        h('label', { class: 'form-check-row' }, [
          h('input', { type: 'checkbox', id: 'register-terms', ref: termsRef }),
          h('span', null, 'I accept the server\'s terms:'),
        ]),
        h('ul', { class: 'register-terms__list' }, policies.map((p) => h('li', { key: p.url },
          h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, p.name)))),
      ]),
      error && h('div', { class: 'auth-error visible', role: 'alert' }, error),
      h(FormFooter, {
        submitLabel: busy ? 'Creating…' : 'Create account', onCancel: onBack, busy, cancelId: 'register-back',
      }),
    ]),
  ]);
}
