/**
 * A titled group of fields. An advanced section starts collapsed so the
 * form shows the common fields first.
 */
import { h } from 'preact';

export function Section({ title, advanced = false, children = null }) {
  if (advanced) {
    return h('details', { class: 'form-section form-section--advanced' }, [
      h('summary', { class: 'form-section__title' }, title),
      h('div', { class: 'form-section__body' }, children),
    ]);
  }
  return h('fieldset', { class: 'form-section' }, [
    h('legend', { class: 'form-section__title' }, title),
    children,
  ]);
}
