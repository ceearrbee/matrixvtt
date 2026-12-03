/**
 * One labelled form field with an optional visible help line.
 * `children` is a function that receives the input attributes, so the
 * caller picks the element (input, select, textarea).
 */
import { h } from 'preact';

/**
 * @param {{ id: string, label: string, help?: string, required?: boolean,
 *   children?: (attrs: Record<string, any>) => any }} props
 */
export function Field({ id, label, help = '', required = false, children }) {
  const helpId = help ? `${id}-help` : null;
  const attrs = {
    id,
    class: 'form-input',
    ...(helpId ? { 'aria-describedby': helpId } : {}),
    ...(required ? { required: true, 'aria-required': 'true' } : {}),
  };
  return h('div', { class: 'form-group' }, [
    h('label', { class: 'form-label', for: id }, [
      label,
      required && h('span', { class: 'form-required', 'aria-hidden': 'true' }, ' *'),
    ]),
    children?.(attrs),
    helpId && h('p', { id: helpId, class: 'form-hint' }, help),
  ]);
}
