/** One beat in the guide editor: title, read-aloud text, GM text, the areas it unlocks, and its place in the order. */
import { h } from 'preact';
import { GUIDE_AREAS } from '../../utils/constants.js';
import { Field } from '../form-kit/Field.jsx';
import { Section } from '../form-kit/Section.jsx';
import { toggleUnlock } from './guide-draft.js';

const AREA_LABEL = { dice: 'Dice', sheet: 'Sheet', combat: 'Combat', maps: 'Maps', handouts: 'Handouts', chat: 'Chat' };

/** @param {{ beat: any, index: number, count: number, onPatch: (patch: any) => void, onMove: (delta: number) => void, onRemove: () => void }} props */
export function GuideBeatFields({ beat, index, count, onPatch, onMove, onRemove }) {
  const n = index + 1;
  const id = `guide-beat-${index}`;
  const button = (label, text, disabled, onClick) => h('button', {
    type: 'button', class: 'dbt dbt--sm', 'aria-label': label, disabled, onClick,
  }, text);
  return h('div', { 'data-beat': beat.id, class: 'guide-beat' }, h(Section, { title: `Beat ${n}` }, [
    h(Field, { id: `${id}-title`, label: 'Title', required: true }, (attrs) =>
      h('input', { ...attrs, type: 'text', value: beat.title, onInput: (e) => onPatch({ title: e.currentTarget.value }) })),
    h(Field, { id: `${id}-text`, label: 'Read-aloud text', help: 'Players see this.' }, (attrs) =>
      h('textarea', { ...attrs, rows: 3, value: beat.text, onInput: (e) => onPatch({ text: e.currentTarget.value }) })),
    h(Field, { id: `${id}-gm-text`, label: 'GM text', help: 'Only the GM sees this.' }, (attrs) =>
      h('textarea', { ...attrs, rows: 2, value: beat.gm_text ?? '', onInput: (e) => onPatch({ gm_text: e.currentTarget.value }) })),
    h('div', { class: 'form-group', role: 'group', 'aria-label': `Areas beat ${n} unlocks` }, [
      h('div', { class: 'form-label' }, 'Unlocks'),
      ...GUIDE_AREAS.map((area) => h('label', { class: 'form-check-row', key: area }, [
        h('input', {
          type: 'checkbox', 'data-area': area, checked: beat.unlocks.includes(area),
          onChange: () => onPatch({ unlocks: toggleUnlock(beat.unlocks, area) }),
        }),
        AREA_LABEL[area],
      ])),
    ]),
    h('div', { class: 'settings-btn-row' }, [
      button(`Move beat ${n} up`, 'Up', index === 0, () => onMove(-1)),
      button(`Move beat ${n} down`, 'Down', index === count - 1, () => onMove(1)),
      button(`Remove beat ${n}`, 'Remove', count === 1, onRemove),
    ]),
  ]));
}
