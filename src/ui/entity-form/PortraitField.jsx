import { h } from 'preact';
import { useState } from 'preact/hooks';
import { showIconPicker } from '../icon-picker/IconPickerModal.jsx';
import { mediaSrc } from '../../utils/media-src.js';

export function PortraitField({ initial = '' }) {
  const [url, setUrl] = useState(initial || '');

  const onBrowse = () => {
    showIconPicker({
      onSelect: (picked) => setUrl(picked),
    });
  };

  return h('div', { class: 'form-group' }, [
    h('label', { class: 'form-label', for: 'entity-image-url' }, 'Portrait'),
    h('div', { style: 'display:flex;gap:var(--space-md);align-items:center;' }, [
      h('div', {
        style: 'width:48px;height:48px;border-radius:50%;border:0.5px solid var(--color-border-secondary);background:var(--table-portrait, var(--color-background-secondary));display:flex;align-items:center;justify-content:center;flex-shrink:0;',
      }, url
        ? h('img', { src: mediaSrc(url), alt: '', style: 'width:100%;height:100%;border-radius:50%;object-fit:contain;' })
        : h('span', { style: 'font-size:var(--font-size-xs);color:var(--color-text-tertiary);' }, 'None')),
      h('div', { style: 'display:flex;gap:var(--space-sm);align-items:center;flex-wrap:wrap;' }, [
        h('button', {
          type: 'button',
          class: 'dbt dbt--sm',
          onClick: onBrowse,
        }, 'Browse library'),
        url && h('button', {
          type: 'button',
          class: 'dbt dbt--sm dbt--ghost',
          onClick: () => setUrl(''),
        }, 'Remove'),
      ]),
    ]),
    h('input', {
      type: 'text',
      id: 'entity-image-url',
      class: 'form-input',
      placeholder: 'Or paste an image URL…',
      value: url,
      style: 'margin-top:var(--space-md);',
      onInput: (e) => setUrl(e.currentTarget.value),
    }),
  ]);
}
