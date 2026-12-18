/**
 * Handouts tab component and rendering.
 */

import { h } from 'preact';
import { useRef, useLayoutEffect } from 'preact/hooks';
import { bindModalSubmit } from '../utils/forms.js';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { EVERYONE, PRIVATE_HANDOUT_NOTICE, handoutPlayers, readersFields, readersValue } from './handout-readers.js';
import { memberDisplayName } from './member-name.js';
import { confirm } from './confirm-dialogs.jsx';
import { EVENT_TYPES } from '../utils/constants.js';
import { saveChildEntity } from './child-entity-crud.js';
import { allocateEntityId } from '../utils/stable-id.js';
import { showIconPicker } from './icon-picker/IconPickerModal.jsx';
import { bindVisualEditorToggle } from './visual-editor-toggle.js';
import { EditorModeToggle } from './EditorModeToggle.jsx';

function ReadersField({ ui, existing }) {
  const chosen = readersValue(existing);
  const players = handoutPlayers(ui);
  const gone = chosen && chosen !== EVERYONE && !players.some((p) => p.userId === chosen)
    ? [{ userId: chosen, name: memberDisplayName(ui, chosen), character: '' }] : [];
  const options = [
    ['', 'Only you, for now'], [EVERYONE, 'Everyone'],
    ...[...players, ...gone].map((p) => [p.userId, p.character ? `${p.name} (${p.character})` : p.name]),
  ];
  return h('div', { class: 'form-group' }, [
    h('label', { for: 'handout-readers' }, 'Who can read it'),
    h('select', { id: 'handout-readers', class: 'form-input', value: chosen, 'aria-describedby': 'handout-readers-hint' },
      options.map(([value, label]) => h('option', { key: value, value }, label))),
    h('p', { id: 'handout-readers-hint', class: 'form-hint' }, `A handout for one player is hidden from the others here. ${PRIVATE_HANDOUT_NOTICE}`),
  ]);
}

function HandoutForm({ ui, editId, existing, onClose }) {
  const isEdit = !!existing;
  const rootRef = useRef(null);
  const toggleRef = useRef(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const contentTa = root.querySelector('#handout-content');
    const editorToggle = bindVisualEditorToggle(root, contentTa);
    toggleRef.current = editorToggle;
    return () => editorToggle.destroy();
  }, []);

  const pickIcon = () => showIconPicker({
    onSelect: (url) => {
      const input = rootRef.current?.querySelector('#handout-image');
      if (input) input.value = url;
    },
  });

  const submit = bindModalSubmit({
    root: () => rootRef.current,
    fields: {
      title: 'handout-title',
      content: 'handout-content',
      image_url: 'handout-image',
      readers: 'handout-readers',
    },
    required: { title: 'Title' },
    flush: () => toggleRef.current?.flush(),
    toast: (msg, kind) => ui._toast(msg, kind),
    persist: async ({ readers, ...fields }) => {
      const data = { ...fields, ...readersFields(readers) };
      const id = editId ?? await allocateEntityId('handout', ui.state.handouts);
      const handout = isEdit ? { ...existing, ...data } : { ...data, created_at: Date.now() };
      return saveChildEntity(ui, {
        eventType: EVENT_TYPES.HANDOUT,
        id, entity: handout, noun: 'handout', verb: isEdit ? 'update' : 'create',
      });
    },
    onClose,
  });

  return h('div', { ref: rootRef }, [
    h('div', { class: 'form-group' }, [
      h('label', { for: 'handout-title' }, ['Title ', h('span', { 'aria-hidden': 'true' }, '*')]),
      h('input', { id: 'handout-title', type: 'text', class: 'form-input', placeholder: "e.g. The Mayor's Letter", required: true, 'aria-required': 'true', defaultValue: existing?.title ?? '', title: 'The name of the handout' }),
    ]),
    h('div', { class: 'form-group' }, [
      h(EditorModeToggle, { label: 'Content', for: 'handout-content' }),
      h('textarea', { id: 'handout-content', class: 'form-input', rows: '5', placeholder: 'Read-aloud text…', style: 'resize:vertical;width:100%;', title: 'The detailed markdown text of the handout', defaultValue: existing?.content ?? '' }),
    ]),
    h('div', { class: 'form-group' }, [
      h('label', { for: 'handout-image' }, 'Image URL (optional)'),
      h('div', { style: 'display:flex;gap:var(--space-sm);align-items:center;' }, [
        h('input', { id: 'handout-image', type: 'text', class: 'form-input', placeholder: 'Paste a URL or browse the library…', defaultValue: existing?.image_url ?? '', title: 'A URL or icon path to display with the handout', style: 'flex:1;' }),
        h('button', { type: 'button', class: 'dbt dbt--sm', id: 'handout-pick-icon', title: 'Browse the built-in icon library', onClick: pickIcon }, 'Library'),
      ]),
    ]),
    h(ReadersField, { ui, existing }),
    h('div', { class: 'form-actions' }, [
      h('button', { class: 'dbt', 'data-modal-close': true, 'aria-label': 'Cancel and close', title: 'Discard changes' }, 'Cancel'),
      h('button', { class: 'dbt btn-primary', id: 'handout-submit', 'aria-label': `${isEdit ? 'Save' : 'Create'} handout`, title: isEdit ? 'Save changes' : 'Create new handout', onClick: submit }, isEdit ? 'Save' : 'Create'),
    ]),
  ]);
}

export function showHandoutForm(ui, editId = null) {
  const existing = editId ? ui.state.handouts.get(editId) : null;
  const isEdit = !!existing;
  openModal((close) =>
    h(Modal, { id: 'handout-form-modal', title: isEdit ? 'Edit handout' : 'Add handout', autoFocusSelector: '#handout-title', guardUnsaved: true, onClose: close },
      h(HandoutForm, { ui, editId, existing, onClose: close }),
    ),
  );
}

// `showHandoutModal` was replaced by the floating-doc viewer (see
// FloatingDoc.jsx). Modal-wiring.js now redirects ui.showHandoutModal
// to ui.openDoc('handout', id). Handouts and Pages share one read
// surface - wikilink handling and stack-on-top of previous opens all
// live there.

export async function toggleHandoutVisibility(ui, id) {
  const handout = ui.state.handouts.get(id);
  if (!handout || !ui.state.isGM()) return;
  await ui.state.updateHandout(id, { ...handout, ...readersFields(handout.visible_to_players ? '' : EVERYONE) });
}

// Tables (showTableForm, rollTable, deleteTable) live in `src/ui/tables/`
// - this file is for handouts only.

export function deleteHandout(ui, id) {
  if (!ui.state.isGM()) return;
  const handout = ui.state.handouts.get(id);
  const name = handout?.title || 'this handout';
  confirm(h('span', null, ['Delete handout ', h('strong', null, name), '?']), async () => {
    await ui.state.removeHandout(id);
  }, { title: 'Delete handout', confirmText: 'Delete handout', confirmClass: 'dbt--danger' });
}
