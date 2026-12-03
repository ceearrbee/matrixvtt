/**
 * Edit a short list of words as chips. The list is stored as comma text
 * in a hidden input with `id`, so FormReader reads it like any field.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';

function splitChips(text) {
  return String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

export function ChipList({ id, label, initial = '', help = '' }) {
  const [chips, setChips] = useState(splitChips(initial));
  const [draft, setDraft] = useState('');
  const entryId = `${id}-entry`;
  const helpId = help ? `${entryId}-help` : null;

  const commit = () => {
    const added = splitChips(draft).filter((c) => !chips.includes(c));
    if (added.length > 0) setChips([...chips, ...added]);
    setDraft('');
  };
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ',') return;
    e.preventDefault();
    commit();
  };

  return h('div', { class: 'form-group chip-list' }, [
    h('label', { class: 'form-label', for: entryId }, label),
    chips.length > 0 && h('ul', { class: 'chip-list__chips' }, chips.map((chip) =>
      h('li', { key: chip, class: 'chip-list__chip' }, [
        h('span', null, chip),
        h('button', {
          type: 'button', class: 'chip-list__remove', 'aria-label': `Remove ${chip}`, title: `Remove ${chip}`,
          onClick: () => setChips(chips.filter((c) => c !== chip)),
        }, '×'),
      ]))),
    h('input', {
      type: 'text', class: 'form-input', id: entryId, value: draft,
      ...(helpId ? { 'aria-describedby': helpId } : {}),
      onInput: (e) => setDraft(e.currentTarget.value), onKeyDown, onBlur: commit,
    }),
    helpId && h('p', { id: helpId, class: 'form-hint' }, help),
    h('input', { type: 'hidden', id, value: chips.join(', ') }),
  ]);
}
