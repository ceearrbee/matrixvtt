/**
 * Short form for starting a new scene-thread.
 *
 * Two fields: title (required) + opening post (optional). On submit
 * we route to scene-mode.startScene which writes the thread root and
 * sets the active-scene signal. Anything markdown-y in the opening
 * post is preserved in `body` (source-of-truth) and rendered to
 * `formatted_body` for foreign clients via the same DOMPurified
 * renderMarkdown helper the rest of the chat uses.
 */

import { h } from 'preact';
import { useRef, useLayoutEffect } from 'preact/hooks';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { startScene } from './scene-mode.js';
import { bindVisualEditorToggle } from './visual-editor-toggle.js';
import { EditorModeToggle } from './EditorModeToggle.jsx';

function SceneStartForm({ ui, onClose }) {
  const rootRef = useRef(null);
  const toggleRef = useRef(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const openingTa = root.querySelector('#scene-opening');
    const editorToggle = bindVisualEditorToggle(root, openingTa);
    toggleRef.current = editorToggle;
    return () => editorToggle.destroy();
  }, []);

  // Returns without closing on validation/network failure so the form
  // stays editable; startScene already toasts on those paths.
  const submit = async () => {
    toggleRef.current?.flush();
    const root = rootRef.current;
    const title = root.querySelector('#scene-title').value;
    const opener = root.querySelector('#scene-opening').value;
    if (!title.trim()) { ui._toast?.('Scene title is required', 'error'); return; }
    const scene = await startScene(ui, title, opener);
    if (!scene) return;
    ui._toast?.(`Scene started: ${scene.title}`, 'success');
    onClose();
  };

  return h('div', { ref: rootRef }, [
    h('p', { style: 'margin:0 0 var(--space-lg);color:var(--color-text-secondary);font-size:13px;line-height:1.5;' },
      'Posts a scene heading that everyone in the campaign can reply to. Every chat you send while in this scene posts under it. Use the Leave button on the scene banner to go back to the main chat.'),
    h('div', { class: 'form-group' }, [
      h('label', { for: 'scene-title' }, ['Title ', h('span', { 'aria-hidden': 'true' }, '*')]),
      h('input', { id: 'scene-title', type: 'text', class: 'form-input', required: true, 'aria-required': 'true', placeholder: 'e.g. The Drowned Chapel', defaultValue: '' }),
    ]),
    h('div', { class: 'form-group' }, [
      h(EditorModeToggle, { label: 'Opening post (optional)', for: 'scene-opening' }),
      h('textarea', { id: 'scene-opening', class: 'form-input', rows: '6', style: 'resize:vertical;width:100%;font-family:inherit;', placeholder: 'Set the stage. Players can reply to this scene.' }),
    ]),
    h('div', { class: 'form-actions' }, [
      h('button', { class: 'dbt', 'data-modal-close': true }, 'Cancel'),
      h('button', { class: 'dbt btn-primary', id: 'scene-submit', onClick: submit }, 'Start scene'),
    ]),
  ]);
}

export function showSceneStartModal(ui) {
  openModal((close) =>
    h(Modal, { id: 'scene-start-modal', title: 'Start a scene', autoFocusSelector: '#scene-title', guardUnsaved: true, onClose: close },
      h(SceneStartForm, { ui, onClose: close }),
    ),
  );
}
