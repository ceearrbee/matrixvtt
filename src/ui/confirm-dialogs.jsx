/**
 * Preact confirm dialogs + imperative helpers. The exported functions keep
 * the signatures the old ModalFactory.confirm / confirmAsync / confirmTyped
 * had, so call sites only change which module they import from.
 *
 * `message` may be a string or a Preact vnode (callers that need emphasis
 * pass a vnode instead of an HTML string).
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';

function ConfirmDialog({ id, title, message, confirmText, cancelText, confirmClass, confirmId, onConfirm, onClose }) {
  return h(Modal, { id, title, maxWidth: '400px', onClose }, [
    h('p', { style: 'margin-bottom: var(--space-3xl);' }, message),
    h('div', { class: 'form-actions' }, [
      h('button', { type: 'button', class: 'dbt', 'data-cancel': true, onClick: onClose }, cancelText),
      h('button', {
        type: 'button', class: `dbt ${confirmClass}`, 'data-confirm': true, id: confirmId || undefined,
        onClick: () => { onConfirm?.(); onClose?.(); },
      }, confirmText),
    ]),
  ]);
}

function ConfirmAsyncDialog({ id, title, message, confirmText, busyText, cancelText, confirmClass, confirmId, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onConfirm?.();
      onClose?.();
    } catch (err) {
      setError(err?.message || String(err));
      setBusy(false);
    }
  };
  return h(Modal, { id, title, maxWidth: '420px', onClose }, [
    h('p', { style: 'margin-bottom: var(--space-2xl);' }, message),
    error
      ? h('div', {
          class: 'confirm-async-error', 'data-error': true, role: 'alert',
          style: 'color:var(--color-text-danger);font-size:var(--font-size-sm);margin-bottom:var(--space-xl);',
        }, error)
      : null,
    h('div', { class: 'form-actions' }, [
      h('button', { type: 'button', class: 'dbt', 'data-cancel': true, disabled: busy, onClick: onClose }, cancelText),
      h('button', {
        type: 'button', class: `dbt ${confirmClass}`, 'data-confirm': true, id: confirmId || undefined, disabled: busy, onClick: run,
      }, busy ? busyText : confirmText),
    ]),
  ]);
}

function ConfirmTypedDialog({ id, title, message, phrase, confirmText, cancelText, confirmClass, onConfirm, onClose }) {
  const [value, setValue] = useState('');
  const instrId = `${id}-instr`;
  const matched = value === phrase;
  return h(Modal, { id, title, maxWidth: '440px', autoFocusSelector: '[data-typed-input]', onClose }, [
    h('p', { style: 'margin-bottom: var(--space-xl);' }, message),
    h('p', {
      id: instrId,
      style: 'margin-bottom: var(--space-md); color: var(--color-text-secondary); font-size: var(--font-size-sm);',
    }, ['Type ', h('strong', null, phrase), ' to confirm.']),
    h('input', {
      type: 'text', 'data-typed-input': true, 'aria-describedby': instrId,
      'aria-label': `Type ${phrase} to confirm`,
      autocomplete: 'off', autocapitalize: 'off', spellcheck: false,
      style: 'width: 100%; margin-bottom: var(--space-2xl);',
      value, onInput: (e) => setValue(e.target.value),
    }),
    h('div', { class: 'form-actions' }, [
      h('button', { type: 'button', class: 'dbt', 'data-cancel': true, onClick: onClose }, cancelText),
      h('button', {
        type: 'button', class: `dbt ${confirmClass}`, 'data-confirm': true, disabled: !matched,
        onClick: () => { if (matched) { onConfirm?.(); onClose?.(); } },
      }, confirmText),
    ]),
  ]);
}

/**
 * Run `onCancel` whenever the modal goes away without a confirm. The confirm
 * path flips `confirmed` first (the dialog calls onConfirm before onClose).
 * Cancel, X, Escape, overlay and host teardown all reach `onDispose`, so an
 * await-style caller always gets an answer.
 */
function withCancel(onCancel, build) {
  let didConfirm = false;
  const markConfirmed = () => { didConfirm = true; };
  return openModal((close) => build(close, markConfirmed), {
    onDispose: () => { if (!didConfirm) onCancel?.(); },
  });
}

export function confirm(message, onConfirm, options = {}) {
  const {
    title = 'Confirm', confirmText = 'Confirm', cancelText = 'Cancel',
    confirmClass = 'btn-primary', id = 'confirm-modal', confirmId = null, onCancel = null,
  } = options;
  return withCancel(onCancel, (close, markConfirmed) =>
    h(ConfirmDialog, {
      id, title, message, confirmText, cancelText, confirmClass, confirmId,
      onConfirm: () => { markConfirmed(); onConfirm?.(); }, onClose: close,
    }),
  );
}

/**
 * Promise-flavoured confirm for await-style callers. Resolves true on
 * confirm; false on cancel, X, Escape, or overlay dismissal.
 */
export function confirmed(message, options = {}) {
  return new Promise((resolve) => {
    confirm(message, () => resolve(true), { ...options, onCancel: () => resolve(false) });
  });
}

function ChoiceDialog({ id, title, message, choices, onChoose, onClose }) {
  return h(Modal, { id, title, maxWidth: '420px', onClose }, [
    h('p', { style: 'margin-bottom: var(--space-3xl);' }, message),
    h('div', { class: 'form-actions' }, choices.map((choice) => h('button', {
      type: 'button', class: `dbt ${choice.className ?? ''}`, 'data-choice': choice.value,
      onClick: () => { onChoose(choice.value); onClose?.(); },
    }, choice.label))),
  ]);
}

/**
 * Two named outcomes instead of confirm and cancel. Resolves with the
 * clicked choice's value, or null when the dialog is dismissed (X,
 * Escape, overlay), so the caller can treat a dismissal as "not yet".
 *
 * @param {string} message
 * @param {{ id?: string, title?: string, choices: {value: string, label: string, className?: string}[] }} options
 * @returns {Promise<string|null>}
 */
export function chosen(message, { id = 'choice-modal', title = 'Choose', choices }) {
  return new Promise((resolve) => {
    openModal((close) => h(ChoiceDialog, { id, title, message, choices, onChoose: resolve, onClose: close }), {
      onDispose: () => resolve(null),
    });
  });
}

export function confirmAsync(message, onConfirm, options = {}) {
  const {
    title = 'Confirm', confirmText = 'Confirm', busyText = 'Working…', cancelText = 'Cancel',
    confirmClass = 'btn-primary', id = 'confirm-async-modal', confirmId = null, onCancel = null,
  } = options;
  return withCancel(onCancel, (close, markConfirmed) =>
    h(ConfirmAsyncDialog, {
      id, title, message, confirmText, busyText, cancelText, confirmClass, confirmId,
      // Mark confirmed only after the async work resolves - a rejected
      // attempt the user then dismisses should still count as a cancel.
      onConfirm: async () => { await onConfirm?.(); markConfirmed(); }, onClose: close,
    }),
  );
}

export function confirmTyped(message, phrase, onConfirm, options = {}) {
  const {
    title = 'Confirm', confirmText = 'Confirm', cancelText = 'Cancel',
    confirmClass = 'dbt--danger', id = 'confirm-typed-modal', onCancel = null,
  } = options;
  return withCancel(onCancel, (close, markConfirmed) =>
    h(ConfirmTypedDialog, {
      id, title, message, phrase, confirmText, cancelText, confirmClass,
      onConfirm: () => { markConfirmed(); onConfirm?.(); }, onClose: close,
    }),
  );
}
