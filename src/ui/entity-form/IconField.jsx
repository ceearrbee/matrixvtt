/**
 * Optional icon for an item or spell: a URL field, a preview of the
 * stored icon, and a button that opens the built-in icon library.
 */
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import { showIconPicker } from '../icon-picker/IconPickerModal.jsx';

export function IconField({ prefix, initial = '' }) {
  const inputRef = useRef(null);
  const pickIcon = () => showIconPicker({
    onSelect: (url) => { if (inputRef.current) inputRef.current.value = url; },
  });
  const id = `${prefix}-image-url`;
  return h('div', { class: 'form-group' }, [
    h('label', { class: 'form-label', for: id }, 'Icon (optional)'),
    h('div', { class: 'icon-field' }, [
      initial && h('img', { src: initial, alt: '', class: 'icon-field__preview' }),
      h('input', {
        ref: inputRef, type: 'text', class: 'form-input', id,
        placeholder: 'Paste a URL or browse the library…', defaultValue: initial,
      }),
      h('button', { type: 'button', class: 'dbt dbt--sm', id: `${prefix}-pick-icon`, onClick: pickIcon }, 'Browse icons'),
    ]),
  ]);
}
