/** The notes players do not see in the app: the GM's own, and those shared between GMs. */
import { h } from 'preact';
import { pagesSignal } from '../../state/signals.js';
import { getVisiblePages } from '../../state/reader.js';
import { PAGE_VISIBILITY, TABS } from '../../utils/constants.js';
import { plainText } from './plain-text.js';

export function NotesPaper({ ui, lower }) {
  pagesSignal.value;
  const notes = getVisiblePages(ui.state)
    .filter((p) => p.visibility === PAGE_VISIBILITY.GM || p.visibility === PAGE_VISIBILITY.PRIVATE);
  return h('section', { class: 'gm-paper table-paper', 'data-tour': 'notes', 'aria-label': 'Notes' }, [
    h('header', { class: 'gm-paper__head' }, [
      h('h2', { class: 'gm-paper__title' }, 'Notes'),
      lower && h('button', { type: 'button', class: 'sheet-card__full', 'data-tour': 'lower', onClick: lower.onToggle }, lower.low ? 'Raise screen' : 'Lower screen'),
    ]),
    notes.length === 0 && h('p', { class: 'gm-paper__hint' }, 'Players do not see what you write here.'),
    ...notes.map((note) => h('article', { key: note.id, class: 'gm-note' }, [
      h('button', { type: 'button', class: 'show-row__name', onClick: () => ui.openDoc('page', note.id) }, note.title || 'Untitled note'),
      h('p', { class: 'gm-paper__text gm-note__text' }, plainText(note.body)),
    ])),
    h('div', { class: 'gm-paper__links' }, [
      h('button', { type: 'button', class: 'sheet-card__full', onClick: () => ui.showPageForm() }, 'Write a note'),
      h('button', { type: 'button', class: 'sheet-card__full', onClick: () => ui.switchTab(TABS.NPC) }, 'NPCs'),
    ]),
  ]);
}
