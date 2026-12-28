/**
 * GuidesPanel - the guides in this room: Start, Stop, Reset, write, edit,
 * delete and keep in the library.
 * Rendered inside the GM sidebar tab.
 */
import { h } from 'preact';
import { guidesSignal, guideProgressSignal } from '../../../state/signals.js';
import { GUIDE_PACE, LIBRARY_KIND } from '../../../utils/constants.js';
import { showErrorNotification } from '../../../utils/errorHandling.js';
import { validGuides } from '../../guides/guide-view.js';
import { startGuide, stopGuide } from '../../guides/guide-actions.js';
import { confirm } from '../../confirm-dialogs.jsx';
import { SaveToLibraryButton } from '../../library/SaveToLibraryButton.jsx';
import { showGuideEditor } from '../../guides/GuideEditor.jsx';
import { TrashIcon } from '../../icons/index.jsx';

const PACE_LABEL = { [GUIDE_PACE.GM]: 'GM-paced', [GUIDE_PACE.SELF]: 'Self-paced' };

function statusOf(room) {
  if (!room) return 'Not started';
  return room.active ? 'Running' : 'Stopped';
}

function deleteGuide(ui, guide) {
  confirm(`Delete "${guide.name}" and its progress?`, () => {
    ui.state.removeGuide(guide.id).catch(showErrorNotification);
  }, { title: 'Delete adventure', confirmText: 'Delete adventure', confirmClass: 'dbt--danger' });
}

function GuideRow({ ui, guide, room }) {
  const button = (verb, run) => h('button', {
    type: 'button', class: 'dbt dbt--sm', 'aria-label': `${verb} ${guide.name}`, onClick: run,
  }, verb);
  return h('li', { class: 'guide-row', 'data-guide': guide.id, style: 'margin-bottom:var(--space-lg);' }, [
    h('b', { key: 'name' }, guide.name),
    h('div', { class: 'muted-small', key: 'status' }, `${PACE_LABEL[guide.pace]}, ${statusOf(room)}`),
    h('div', { class: 'settings-btn-row', key: 'buttons' }, [
      room?.active ? button('Stop', () => stopGuide(ui, guide)) : button('Start', () => startGuide(ui, guide)),
      room && button('Reset', () => ui.state.resetGuideProgress(guide.id).catch(showErrorNotification)),
      button('Edit', () => showGuideEditor(ui, guide)),
      h(SaveToLibraryButton, { ui, kind: LIBRARY_KIND.GUIDE, entity: guide }),
      h('button', {
        type: 'button', class: 'dbt dbt--compact', style: 'color:var(--color-text-danger)',
        'aria-label': `Delete ${guide.name}`, title: 'Delete adventure', onClick: () => deleteGuide(ui, guide),
      }, h(TrashIcon, {})),
    ]),
  ]);
}

/** @param {{ ui: any }} props */
export function GuidesPanel({ ui }) {
  const guides = [...validGuides(guidesSignal.value).values()];
  const progress = guideProgressSignal.value;
  return h('div', { class: 'gm-panel gm-panel--guides', style: 'padding:var(--space-xl);' }, [
    h('button', {
      type: 'button', class: 'dbt dbt--sm btn-primary', style: 'margin-bottom:var(--space-lg);',
      onClick: () => showGuideEditor(ui), key: 'new',
    }, 'New adventure'),
    guides.length === 0
      ? h('div', { class: 'muted-small', style: 'text-align:center;margin-top:var(--space-3xl);', key: 'none' }, 'No adventures yet')
      : h('ul', { style: 'list-style:none;margin:0;padding:0;', key: 'list' },
        guides.map((guide) => h(GuideRow, { key: guide.id, ui, guide, room: progress.get(guide.id) }))),
  ]);
}
