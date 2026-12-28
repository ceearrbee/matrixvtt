/**
 * MapForm - right-pane editor inside MapsPanel. Submits via the
 * shared `submitMapForm` helper so the form stays DOM-driven (the
 * existing tests poke fields and call submitMapForm directly).
 */

import { h } from 'preact';
import { useState } from 'preact/hooks';
import { autoFitCellSize } from '../utils/image-fit.js';
import { SourceField } from './map-form/SourceField.jsx';
import { LayerFieldset } from './map-form/LayerFieldset.jsx';
import { Field } from './form-kit/Field.jsx';
import { Section } from './form-kit/Section.jsx';
import { FormFooter } from './form-kit/FormFooter.jsx';
import { FOG_START } from '../utils/ui-constants.js';
import { EmptyPane } from './map-form/EmptyPane.jsx';

const FOG_STARTS = [[FOG_START.HIDDEN, 'Hidden'], [FOG_START.REVEALED, 'Revealed']];
const TINTS = [
  ['', 'None'], ['daylight', 'Daylight'], ['dawn', 'Dawn'], ['dusk', 'Dusk'], ['night', 'Night'],
  ['cave', 'Cave'], ['underwater', 'Underwater'], ['hellscape', 'Hellscape'],
];

const numberInput = (value, min) => (attrs) => h('input', { type: 'number', ...attrs, value, min });
const select = (value, options) => (attrs) =>
  h('select', { ...attrs, class: 'form-select', value },
    options.map(([v, label]) => h('option', { value: v }, label)));

function MapForm({ ui, mapConfig, isNewMode, selectedId, onSaved, onCancel, onCalibrate, submit }) {
  const def = {
    name: mapConfig?.name || (isNewMode ? 'New map' : 'Untitled'),
    w: mapConfig?.width_cells || 20,
    h: mapConfig?.height_cells || 15,
    px: mapConfig?.cell_px || 40,
    url: mapConfig?.image_url || '',
    offsetX: mapConfig?.grid_offset_x || 0,
    offsetY: mapConfig?.grid_offset_y || 0,
    tint: mapConfig?.env_tint || '',
  };
  const [layers, setLayers] = useState((mapConfig?.layers || []).map((l, i) => ({ ...l, _k: i })));
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const modal = e.currentTarget.closest('.modal-content')?.parentElement ?? e.currentTarget;
    setBusy(true);
    try {
      if (await submit(ui, modal, selectedId)) onSaved();
    } finally {
      setBusy(false);
    }
  };

  return h('div', { class: 'map-form-pane' }, h('form', { id: 'map-form', onSubmit, noValidate: true }, [
    h(Section, { title: 'Map' }, [
      h(Field, { id: 'map-name', label: 'Map name', required: true }, (attrs) =>
        h('input', { type: 'text', ...attrs, value: def.name, autofocus: true })),
      h(SourceField, { ui, mapConfig, url: def.url, mapId: selectedId, mapSize: { width_cells: def.w, height_cells: def.h, cell_px: def.px } }),
      h(Field, { id: 'map-env-tint', label: 'Lighting', help: 'Tints the whole map for time of day or setting.' },
        select(def.tint, TINTS)),
      isNewMode && h(Field, {
        id: 'map-fog-start', label: 'Fog at start',
        help: 'Hidden covers the whole map until you reveal it. Revealed shows all of it to players.',
      }, select(FOG_START.HIDDEN, FOG_STARTS)),
    ]),
    h(Section, { title: 'Grid' }, [
      h('div', { class: 'form-row' }, [
        h(Field, { id: 'map-width', label: 'Width (squares)' }, numberInput(def.w, 5)),
        h(Field, { id: 'map-height', label: 'Height (squares)' }, numberInput(def.h, 5)),
      ]),
      !isNewMode && h('div', { class: 'form-group' }, [
        h('button', {
          type: 'button', class: 'dbt dbt--sm', id: 'calibrate-grid-btn',
          'aria-describedby': 'calibrate-grid-help',
          onClick: () => onCalibrate?.(selectedId),
        }, 'Calibrate grid'),
        h('p', { id: 'calibrate-grid-help', class: 'form-hint' },
          'Drag a box over one grid square on the map to set the square size and offset.'),
      ]),
    ]),
    h(Section, { title: 'Advanced', advanced: true }, [
      h(Field, {
        id: 'map-cell-px', label: 'Grid cell size (pixels)',
        help: 'Pixels per grid square in the image. Auto-fit uses the width and height of the image.',
      }, (attrs) => h('div', { class: 'row-sm' }, [
        h('input', { type: 'number', ...attrs, class: 'form-input flex-1', value: def.px, min: 20 }),
        h('button', {
          type: 'button', class: 'dbt dbt--sm',
          onClick: (e) => autoFitCellSize(e.currentTarget, ui),
        }, 'Auto-fit'),
      ])),
      h('div', { class: 'form-row' }, [
        h(Field, {
          id: 'map-grid-offset-x', label: 'Grid offset X (pixels)',
          help: 'How far the image\'s own grid starts from the left edge.',
        }, numberInput(def.offsetX, 0)),
        h(Field, {
          id: 'map-grid-offset-y', label: 'Grid offset Y (pixels)',
          help: 'How far the image\'s own grid starts from the top edge.',
        }, numberInput(def.offsetY, 0)),
      ]),
    ]),
    h(Section, { title: 'Layers', advanced: true }, [
      h('p', { class: 'form-hint' }, 'Extra images drawn over the map, such as a roof the GM can hide.'),
      h('div', { id: 'map-layers-list' },
        layers.map((l, i) => h(LayerFieldset, {
          key: l._k, layer: l, index: i,
          onRemove: () => setLayers(ls => ls.filter((_, j) => j !== i)),
        }))),
      h('button', {
        type: 'button', class: 'dbt dbt--sm', id: 'add-layer-btn',
        onClick: () => setLayers(ls => [...ls, { _k: Date.now() }]),
      }, 'Add layer'),
    ]),
    h(FormFooter, { submitLabel: 'Save map', onCancel, busy }),
  ]));
}

export function MapFormPanel({
  ui, selectedMap, isNewMode, selectedId, hasMaps = false, onSaved, onCancel, onCalibrate, onNew, submit,
}) {
  if (!ui.state.isGM()) return h('div', { class: 'map-form-empty' }, h('p', null, 'View only'));
  if (!selectedMap && !isNewMode) return h(EmptyPane, { ui, hasMaps, onNew });
  return h('div', null, [
    h('div', { class: 'map-form-header' },
      h('h3', null, isNewMode ? 'Create map' : 'Edit map')),
    h(MapForm, { ui, mapConfig: selectedMap, isNewMode, selectedId, onSaved, onCancel, onCalibrate, submit }),
  ]);
}
