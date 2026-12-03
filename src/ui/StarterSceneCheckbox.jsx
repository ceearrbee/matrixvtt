import { h } from 'preact';

/** @param {{ id: string, checked: boolean, onChange: (checked: boolean) => void }} props */
export function StarterSceneCheckbox({ id, checked, onChange }) {
  const helpId = `${id}-help`;
  return h('div', { class: 'form-group' }, [
    h('label', { class: 'form-check-row' }, [
      h('input', {
        type: 'checkbox', id, checked, 'aria-describedby': helpId,
        onChange: (e) => onChange(e.target.checked),
      }),
      h('span', null, 'Start with a sample scene'),
    ]),
    h('p', { id: helpId, class: 'form-hint' },
      'Adds one small room: a map, two NPCs, a read-aloud handout and a GM note. Delete any of it later.'),
  ]);
}
