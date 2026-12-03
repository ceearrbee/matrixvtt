/**
 * A checkbox with its explanation in a visible line under it, tied to the
 * input. The kit's Field puts the label above the input, which suits text
 * and selects but not a checkbox. `help` adds a help icon after the line.
 */
import { h } from 'preact';
import { HelpIcon } from '../HelpIcon.jsx';

/** @param {{ id: string, label: string, hint: string, help?: { term: string, label: string }, inputProps?: Record<string, any> }} props */
export function CheckboxField({ id, label, hint, help = null, inputProps = {} }) {
  const hintId = `${id}-help`;
  return h('div', { class: 'form-group' }, [
    h('label', { class: 'form-label settings-toggle' }, [
      h('input', { type: 'checkbox', id, 'aria-describedby': hintId, ...inputProps }),
      ` ${label}`,
    ]),
    h('p', { id: hintId, class: 'form-hint', 'data-hint-for': id }, hint),
    help && h(HelpIcon, { term: help.term, label: help.label }),
  ]);
}
