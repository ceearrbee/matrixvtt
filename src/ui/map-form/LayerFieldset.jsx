import { h } from 'preact';

export function LayerFieldset({ layer, index, onRemove }) {
  const id = (part) => `map-layer-${index}-${part}`;
  const labelled = (part, label, input) => h('div', { class: 'form-group' }, [
    h('label', { class: 'form-label', for: id(part) }, label),
    h('input', { ...input, id: id(part) }),
  ]);
  return h('fieldset', {
    class: 'map-layer-card',
    'data-layer-index': index,
  }, [
    labelled('name', 'Layer name', { type: 'text', class: 'form-input layer-name', value: layer.name || '' }),
    labelled('url', 'Image URL', { type: 'text', class: 'form-input layer-url', value: layer.image_url || '' }),
    h('div', { class: 'form-row map-layer-card__row' }, [
      labelled('opacity', 'Opacity (0 to 1)', {
        type: 'number', class: 'form-input layer-opacity', value: layer.opacity ?? 1, min: 0, max: 1, step: 0.1,
      }),
      h('label', null, [h('input', { type: 'checkbox', class: 'layer-visible', checked: layer.visible !== false }), ' Show']),
      h('label', null, [h('input', { type: 'checkbox', class: 'layer-gm-only', checked: !!layer.gm_only }), ' GM only']),
      h('button', { type: 'button', class: 'dbt dbt--compact push-right map-layer-card__delete', onClick: onRemove }, 'Delete'),
    ]),
  ]);
}
