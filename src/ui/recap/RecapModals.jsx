/** The GM's box for what happened, and the same text to read again. Loaded on demand. */
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import { v } from '../../utils/schemas/helpers.js';
import { MODAL_WIDTHS } from '../../utils/ui-constants.js';
import { Field } from '../form-kit/Field.jsx';
import { FormFooter } from '../form-kit/FormFooter.jsx';
import { useFormSubmit } from '../form-kit/useFormSubmit.js';
import { openModal } from '../modal-host.js';
import { Modal } from '../Modal.jsx';
import { recapOf, useRecap } from './recap.js';

const FIELDS = { text: { id: 'recap-text' } };
const SCHEMA = v.object({ text: v.string() });

export function RecapForm({ ui, close }) {
  const formRef = useRef(null);
  const { read } = useRecap(ui);
  const current = recapOf(ui.state.settings)?.text ?? '';
  const save = async (values) => {
    const text = values.text?.trim() ?? '';
    if (text === current) return;
    const recap = { text, at: Date.now() };
    await ui.state.updateSettings({ ...ui.state.settings, recap });
    read(recap);
  };
  const { onSubmit, busy } = useFormSubmit({ formRef, fields: FIELDS, schema: SCHEMA, save, onClose: close, action: 'save what happened' });

  return h('form', { ref: formRef, onSubmit, novalidate: true }, [
    h(Field, {
      key: 'text', id: 'recap-text', label: 'What happened', help: 'Everyone sees it once, and new players see it when they join. Empty the box to take it away.',
    }, (attrs) => h('textarea', { ...attrs, rows: 8, maxLength: 2000, defaultValue: current })),
    h(FormFooter, { key: 'foot', submitLabel: 'Save', onCancel: close, busy }),
  ]);
}

export function openRecapForm(ui) {
  openModal((close) => h(Modal, { id: 'recap-form-modal', title: 'Write what happened', maxWidth: MODAL_WIDTHS.MEDIUM, onClose: close }, h(RecapForm, { ui, close })));
}

export function openRecap(ui) {
  openModal((close) => h(Modal, { id: 'recap-modal', title: 'Last time', maxWidth: MODAL_WIDTHS.MEDIUM, onClose: close },
    h('p', { class: 'recap__text' }, recapOf(ui.state.settings)?.text)));
}
