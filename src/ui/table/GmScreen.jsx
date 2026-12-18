/**
 * The GM's standing screen. Three papers hang on the near side: the selected
 * creature, maps and handouts, and notes. The dice roll on its last panel.
 */
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import { CreaturePaper } from './CreaturePaper.jsx';
import { ShowPaper } from './ShowPaper.jsx';
import { NotesPaper } from './NotesPaper.jsx';
import { useDragPast } from './use-drag-past.js';
import './gm-screen.css';

export function GmScreen({ ui, entity, side, lower }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const { dragging, dragProps } = useDragPast(ref);
  return h('div', {
    class: 'gm-screen', 'data-tour': 'screen', ref, role: 'region', 'aria-label': 'Your screen', 'data-dragging': dragging,
  }, [
    h('div', { class: 'gm-screen__papers', key: 'papers' }, [
      h('div', { class: 'gm-screen__panel', key: 'creature' }, h(CreaturePaper, { ui, entity, key: entity?.id })),
      h('div', { class: 'gm-screen__panel', key: 'show' }, h(ShowPaper, { ui, dragProps })),
      h('div', { class: 'gm-screen__panel', key: 'notes' }, h(NotesPaper, { ui, lower })),
    ]),
    h('div', { class: 'gm-screen__panel gm-screen__dice', key: 'dice' }, side),
  ]);
}
