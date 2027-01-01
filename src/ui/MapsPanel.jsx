/**
 * Map management modal (orchestrator + GM submit
 * helper). The list and form sub-components live in MapsList.jsx and
 * MapForm.jsx; the cell-size auto-fit helper lives in
 * src/utils/image-fit.js. `submitMapForm` stays a DOM-driven helper
 * used by tests via gm-wiring.js.
 */

import { h } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import * as v from 'valibot';
import { FormReader, applyFieldErrors } from '../utils/forms.js';
import { intRange } from '../utils/form-schemas.js';
import { MAP_BOUNDS } from '../utils/schemas/world.js';
import { normaliseOffset } from '../map/grid-calibration.js';
import { beginGridCalibration, calibrateNewMap, calibrationRefusal } from '../map/actions/grid-calibration.js';
import { connectableMaps } from '../map/connected-maps.js';
import { showConnectMapForm } from '../map/actions/connect-map-form.js';
import { chosen } from './confirm-dialogs.jsx';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { readFieldValues } from './form-snapshot.js';
import { deleteMap } from './maps/deleteMap.js';
import { mapsSignal, roomMapIdSignal } from '../state/signals.js';
import { MapsList } from './MapsList.jsx';
import { MapFormPanel } from './MapForm.jsx';
import { isMobileViewport } from './useIsMobile.js';
import { uploadMapImage } from './maps/upload-map-image.js';
import { normaliseBackground } from '../map/background-source.js';
import { describeError } from '../utils/errorHandling.js';


function MapsPanelModal({ ui, initialSelectedId, onClose }) {
  // Subscribe to map collection + active-map changes so the list and
  // active highlight update without the prior `tick` re-render hack.
  mapsSignal.value; roomMapIdSignal.value;
  const [selectedId, setSelectedId] = useState(initialSelectedId ?? ui.state.activeMapId);
  const formPanelRef = useRef(null);
  const baselineRef = useRef('');
  const newImageMapRef = useRef(null);

  const maps = Array.from(ui.state.maps.entries());
  const activeId = ui.state.roomMapId;
  const isGM = ui.state.isGM();
  const isNewMode = selectedId === '__new__';
  const selectedMap = isNewMode ? null : (selectedId ? ui.state.maps.get(selectedId) : null);

  useEffect(() => {
    baselineRef.current = formPanelRef.current ? readFieldValues(formPanelRef.current) : '';
  }, [selectedId, isNewMode, Boolean(selectedMap)]);

  // On a phone the form is under the list, out of sight of the map just picked.
  const select = (id) => {
    setSelectedId(id);
    if (isMobileViewport()) formPanelRef.current?.scrollIntoView();
  };

  const isDirty = () => Boolean(formPanelRef.current && readFieldValues(formPanelRef.current) !== baselineRef.current);

  const close = onClose;

  const openMap = async (id) => {
    if (id !== activeId) {
      await ui.state.switchMap(id);
      close();
      ui.updateMapPanel();
    }
  };

  const preview = (id) => {
    ui.state.previewMap(id);
    close();
  };

  // The window's own close guard would ask about unsaved changes; closing
  // it from here has to ask the same, and a room that cannot calibrate is
  // told before anything closes.
  const calibrate = async (id) => {
    const refusal = calibrationRefusal(ui.state);
    if (refusal) { ui._toast?.(refusal, 'info'); return; }
    if (isDirty()) {
      const choice = await chosen('This map has changes you have not saved.', {
        id: 'calibrate-unsaved-choice', title: 'Unsaved changes',
        choices: [
          { value: 'save', label: 'Save first', className: 'btn-primary' },
          { value: 'discard', label: 'Discard changes', className: 'dbt--danger' },
        ],
      });
      if (choice === null) return;
      if (choice === 'save' && !(await submitMapForm(ui, formPanelRef.current, selectedId))) return;
    }
    close();
    beginGridCalibration(ui, id);
  };

  const submit = (formUi, modal, id) => submitMapForm(formUi, modal, id, (newId, config) => {
    newImageMapRef.current = config.image_url ? newId : null;
  });

  const saved = () => {
    close();
    ui.updateMapPanel();
    const calibrateId = newImageMapRef.current;
    newImageMapRef.current = null;
    if (calibrateId) calibrateNewMap(ui, calibrateId);
  };

  const duplicate = async (id) => {
    const newId = await ui.state.duplicateMap(id);
    setSelectedId(newId);
  };

  const del = (id) => {
    deleteMap(ui, id, () => { if (selectedId === id) setSelectedId(ui.state.activeMapId); });
  };

  return h(Modal, {
    id: 'maps-panel-modal',
    title: 'Maps',
    maxWidth: '1200px',
    isDirty,
    onClose: close,
  },
    h('div', { class: 'maps-window' }, [
        h(MapsList, {
          ui, maps, selectedId, activeId, isGM,
          onSelect: select, onOpen: openMap, onPreview: preview, onDuplicate: duplicate, onDelete: del,
          onNew: () => select('__new__'),
          onConnect: connectableMaps(ui.state).length > 0 ? () => showConnectMapForm(ui.state) : null,
        }),
        h('div', { id: 'map-form-panel', class: 'maps-window__form', ref: formPanelRef },
          h(MapFormPanel, {
            ui, selectedMap, isNewMode, selectedId, hasMaps: maps.length > 0,
            onNew: () => setSelectedId('__new__'),
            onSaved: saved,
            onCancel: close,
            onCalibrate: calibrate,
          submit,
        })),
    ]));
}

export function openMapsPanel(ui, selectedMapId = null) {
  // openModal is single-instance per overlay id, so a stale panel left
  // by a render that errored mid-way closes through its own disposer.
  openModal((close) => h(MapsPanelModal, { ui, initialSelectedId: selectedMapId, onClose: close }));
}

const MAP_FIELDS = Object.freeze({
  name: 'map-name',
  width_cells: { id: 'map-width', type: 'int' },
  height_cells: { id: 'map-height', type: 'int' },
  cell_px: { id: 'map-cell-px', type: 'int' },
  grid_offset_x: { id: 'map-grid-offset-x', type: 'int' },
  grid_offset_y: { id: 'map-grid-offset-y', type: 'int' },
  env_tint: { id: 'map-env-tint' },
});

/**
 * A map's size is required and bounded, and the bounds are the room
 * schema's own so the two cannot drift. A cleared Width used to arrive
 * as getInt's 0 and be written as a map zero cells across, because the
 * writer does not validate on the way out - `validateMap` is only wired
 * to incoming events.
 */
export function mapFormSchema() {
  const { cells, cellPx } = MAP_BOUNDS;
  return v.object({
    width_cells: intRange('Map width', cells.min, cells.max, { required: true }),
    height_cells: intRange('Map height', cells.min, cells.max, { required: true }),
    cell_px: intRange('Cell size', cellPx.min, cellPx.max, { required: true }),
    grid_offset_x: intRange('Grid offset X', 0, MAP_BOUNDS.gridOffset.max),
    grid_offset_y: intRange('Grid offset Y', 0, MAP_BOUNDS.gridOffset.max),
  });
}

/**
 * The descriptor rides through the DOM as JSON because submitMapForm is
 * DOM-driven and its signature is depended on by gm-wiring and the
 * existing tests. A stale or hand-edited field must not take the save
 * down with it, so anything unparseable is just no background.
 */
function readBackground(raw) {
  if (!raw) return null;
  try {
    return normaliseBackground(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function submitMapForm(ui, modal, selectedId, onCreated) {
  const $ = (sel) => modal.querySelector(sel);
  const form = new FormReader(modal);
  const layers = Array.from(modal.querySelectorAll('fieldset.map-layer-card')).map(fs => ({
    id: `layer-${Math.random().toString(36).substr(2, 5)}`,
    name: fs.querySelector('.layer-name')?.value || 'Layer',
    image_url: fs.querySelector('.layer-url')?.value,
    opacity: parseFloat(fs.querySelector('.layer-opacity')?.value),
    visible: fs.querySelector('.layer-visible')?.checked,
    gm_only: fs.querySelector('.layer-gm-only')?.checked,
  })).filter(l => l.image_url);

  const { values: data, errors } = form.validate(MAP_FIELDS, mapFormSchema());
  if (Object.keys(errors).length > 0) {
    applyFieldErrors(modal, errors, MAP_FIELDS);
    return false;
  }

  const sourceType = $('#map-source-type')?.value;
  const background = sourceType === 'background' ? readBackground($('#map-background')?.value) : null;

  let imageUrl = background ? null : ($('#map-url')?.value || null);
  if (sourceType === 'upload') {
    const file = $('#map-upload')?.files?.[0];
    if (file) {
      try {
        imageUrl = await uploadMapImage(ui, file);
        if (!imageUrl) return false;
      } catch (err) {
        ui._toast(describeError('Upload failed', err), 'error');
        return false;
      }
    }
  }

  const mapConfig = {
    ...data,
    grid_offset_x: normaliseOffset(data.grid_offset_x, data.cell_px),
    grid_offset_y: normaliseOffset(data.grid_offset_y, data.cell_px),
    image_url: imageUrl, background, layers,
  };
  const fogStart = $('#map-fog-start')?.value;
  try {
    if (!selectedId || selectedId === '__new__') {
      const newId = await (fogStart ? ui.state.createMap(mapConfig, { fogStart }) : ui.state.createMap(mapConfig));
      onCreated?.(newId, mapConfig);
    } else await ui.state.updateMap(selectedId, mapConfig);
    return true;
  } catch (err) { ui._toast(describeError('Could not save the map', err), 'error'); return false; }
}

