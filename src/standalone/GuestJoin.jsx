/**
 * "Join as a guest" on the sign-in screen of an invite link. Offered
 * only when the invite link says the room lets guests in; the display name is the one thing a
 * guest has to give.
 */

import { h } from 'preact';
import { useState, useRef } from 'preact/hooks';
import { Field } from '../ui/form-kit/Field.jsx';
import { loadPendingInvite } from './pending-invite.js';
import {
  GUEST_WARNING, MAX_GUEST_NAME, guestErrorMessage, guestNameError, joinAsGuest,
} from './guest-join.js';

export function GuestJoin({ app }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nameRef = useRef(null);

  const submit = async (e) => {
    e.preventDefault();
    const name = nameRef.current?.value.trim() ?? '';
    const problem = guestNameError(name);
    if (problem) return setError(problem);
    const invite = loadPendingInvite();
    if (!invite) return setError('This invite link has expired. Ask your GM for a new one.');
    setError('');
    setBusy(true);
    try {
      await joinAsGuest(app, { invite, displayName: name });
    } catch (err) {
      setError(guestErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return h('details', { class: 'auth-guest', id: 'guest-join' }, [
    h('summary', null, 'Join as a guest instead'),
    h('form', { id: 'guest-join-form', onSubmit: submit, novalidate: true }, [
      h('p', { class: 'auth-hint', id: 'guest-join-warning' }, GUEST_WARNING),
      h(Field, { id: 'guest-name', label: 'Your name in this campaign', required: true }, (attrs) => h('input', {
        ...attrs, type: 'text', maxLength: MAX_GUEST_NAME, autocomplete: 'nickname', ref: nameRef,
      })),
      error && h('div', { id: 'guest-join-error', class: 'auth-error visible', role: 'alert' }, error),
      h('button', { type: 'submit', class: 'dbt', id: 'guest-join-btn', disabled: busy },
        busy ? 'Joining…' : 'Join as guest'),
    ]),
  ]);
}
