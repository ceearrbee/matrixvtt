/**
 * GuideEditor - write or change a guide. The form covers name, pace,
 * disclosure and the beats; checks, results and choices are written in the
 * whole-guide JSON view. Save stays off until the guide passes validateGuide.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Modal } from '../Modal.jsx';
import { openModal } from '../modal-host.js';
import { Field } from '../form-kit/Field.jsx';
import { FormFooter } from '../form-kit/FormFooter.jsx';
import { GUIDE_PACE } from '../../utils/constants.js';
import { allocateEntityId } from '../../utils/stable-id.js';
import { showErrorNotification } from '../../utils/errorHandling.js';
import { GuideBeatFields } from './GuideBeatFields.jsx';
import { blankBeat, blankGuide, formProblem, moveBeat, parseGuideJson, patchBeat } from './guide-draft.js';

const PROBLEM_ID = 'guide-problem';

function FormView({ draft, setDraft }) {
  const set = (patch) => setDraft({ ...draft, ...patch });
  const setBeats = (beats) => set({ beats });
  return h('div', null, [
    h(Field, { id: 'guide-name-input', label: 'Adventure name', required: true }, (attrs) =>
      h('input', { ...attrs, type: 'text', autocomplete: 'off', value: draft.name, onInput: (e) => set({ name: e.currentTarget.value }) })),
    h(Field, {
      id: 'guide-pace-input', label: 'Pace',
      help: 'GM-paced moves everyone together. Self-paced gives each person their own place, so it works solo.',
    }, (attrs) =>
      h('select', { ...attrs, value: draft.pace, onChange: (e) => set({ pace: e.currentTarget.value }) }, [
        h('option', { value: GUIDE_PACE.GM }, 'GM-paced'),
        h('option', { value: GUIDE_PACE.SELF }, 'Self-paced'),
      ])),
    h('div', { class: 'form-group' }, h('label', { class: 'form-check-row' }, [
      h('input', {
        type: 'checkbox', id: 'guide-disclosure-input', checked: draft.disclosure,
        onChange: (e) => set({ disclosure: e.currentTarget.checked }),
      }),
      'Hide areas until a beat unlocks them',
    ])),
    ...draft.beats.map((beat, i) => h(GuideBeatFields, {
      key: beat.id, beat, index: i, count: draft.beats.length,
      onPatch: (patch) => setBeats(patchBeat(draft.beats, i, patch)),
      onMove: (delta) => setBeats(moveBeat(draft.beats, i, delta)),
      onRemove: () => setBeats(draft.beats.filter((_, at) => at !== i)),
    })),
    h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => setBeats([...draft.beats, blankBeat(draft.beats)]) }, 'Add beat'),
    h('p', { class: 'form-hint' }, 'Checks, results and choices are written in the JSON view.'),
  ]);
}

function JsonView({ text, setText, problem }) {
  return h(Field, { id: 'guide-json-input', label: 'Adventure as JSON' }, (attrs) =>
    h('textarea', {
      ...attrs, rows: 18, spellcheck: false, value: text, style: 'font-family:var(--font-mono, monospace);',
      'aria-invalid': problem ? 'true' : undefined,
      'aria-describedby': problem ? PROBLEM_ID : undefined,
      onInput: (e) => setText(e.currentTarget.value),
    }));
}

/** @param {{ ui: any, guide: any, onClose: () => void }} props */
export function GuideEditor({ ui, guide, onClose }) {
  const [draft, setDraft] = useState(guide);
  const [text, setText] = useState(null);
  const [saving, setSaving] = useState(false);
  const inJson = text !== null;
  const parsed = inJson ? parseGuideJson(text) : null;
  const problem = inJson ? parsed.problem : formProblem(draft);
  // The id belongs to the guide being edited, so a changed id in the JSON is ignored.
  const current = inJson ? { ...parsed.guide, id: guide.id } : draft;

  const save = async (e) => {
    e.preventDefault();
    if (problem || saving) return;
    setSaving(true);
    try {
      await ui.state.addGuide(current);
      onClose();
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setSaving(false);
    }
  };
  const toForm = () => { setDraft(current); setText(null); };

  return h('form', { onSubmit: save, noValidate: true }, [
    h('div', { class: 'settings-btn-row' }, inJson
      ? h('button', { type: 'button', class: 'dbt dbt--sm', disabled: Boolean(problem), onClick: toForm }, 'Back to form')
      : h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => setText(JSON.stringify(draft, null, 2)) }, 'Edit as JSON')),
    inJson ? h(JsonView, { text, setText, problem }) : h(FormView, { draft, setDraft }),
    h('p', { id: PROBLEM_ID, class: inJson ? 'form-error' : 'form-hint', 'aria-live': 'polite' }, problem ?? ''),
    h(FormFooter, { submitLabel: 'Save adventure', submitId: 'guide-submit', onCancel: onClose, busy: Boolean(problem) || saving }),
  ]);
}

/** Opens the editor on `guide`, or on a new one when none is given. */
export async function showGuideEditor(ui, guide = null) {
  const start = guide ?? blankGuide(await allocateEntityId('guide', ui.state.guides));
  return openModal((close) =>
    h(Modal, {
      id: 'guide-editor-modal', title: guide ? 'Edit adventure' : 'New adventure', maxWidth: '720px',
      autoFocusSelector: '#guide-name-input', guardUnsaved: true, onClose: close,
    }, h(GuideEditor, { ui, guide: start, onClose: close })));
}
