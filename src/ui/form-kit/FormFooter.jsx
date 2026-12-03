/**
 * Form buttons: Cancel on the left, the primary submit on the right.
 * `submitLabel` is a plain verb phrase such as "Save map". A multi-step
 * form passes `onBack` to get a Back button beside the primary one.
 */
import { h } from 'preact';

export function FormFooter({
  submitLabel, onCancel, onBack = null, busy = false, submitId = undefined, cancelId = undefined,
}) {
  return h('div', { class: 'form-actions form-footer' }, [
    h('button', { type: 'button', id: cancelId, class: 'dbt', onClick: onCancel }, 'Cancel'),
    h('div', { class: 'form-footer__primary' }, [
      onBack && h('button', { type: 'button', class: 'dbt', onClick: onBack }, 'Back'),
      h('button', { type: 'submit', id: submitId, class: 'dbt btn-primary', disabled: busy }, submitLabel),
    ]),
  ]);
}
