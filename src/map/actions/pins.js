/**
 * Pin actions - Add Pin Here form, Edit, Remove. Pins are persistent
 * named annotations placed by the GM. Storage + render lives in
 * `src/state/writers/world-writers.js` and `src/map/layers/pins.js`.
 */

import { h } from 'preact';
import { useRef, useState } from 'preact/hooks';
import * as v from 'valibot';
import { Modal } from '../../ui/Modal.jsx';
import { openModal } from '../../ui/modal-host.js';
import { emitVttError as emitError } from '../../utils/errorHandling.js';
import { allocateEntityId } from '../../utils/stable-id.js';
import { TOKEN_COLORS } from '../../utils/ui-constants.js';
import { Field } from '../../ui/form-kit/Field.jsx';
import { FormFooter } from '../../ui/form-kit/FormFooter.jsx';
import { useFormSubmit } from '../../ui/form-kit/useFormSubmit.js';
import { LinkSwitches, LINK_FIELDS } from './link-switches.js';
import { destinationOf, showsTrail } from './pin-travel.js';

const FORM_ID = 'pin-form-modal';

/**
 * Every pin on some other map, as picker options. A pin can only lead
 * somewhere else, so the map being edited is left out - and the
 * destination has to exist first, which is why the field says so.
 */
function destinationOptions(mr, mapId) {
  const maps = mr.state?.maps;
  const options = [];
  for (const [id, pin] of mr.state?.pins ?? []) {
    if (!pin || pin.map_id === mapId) continue;
    const mapName = maps?.get(pin.map_id)?.name || 'Untitled map';
    options.push({ id, label: `${mapName} - ${pin.label || 'Unlabelled pin'}` });
  }
  return options;
}

const PIN_FIELDS = {
  label: { id: 'pin-label-input' },
  color: { id: 'pin-color-input' },
  gm_only: { id: 'pin-gm-only', type: 'bool' },
  target_pin_id: { id: 'pin-target-input' },
  ...LINK_FIELDS,
};
const pinSchema = v.object({ label: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter a label')) });

function PinForm({
  submitLabel, action, label = '', color = TOKEN_COLORS.PIN_DEFAULT, gmOnly = true,
  targetPinId = '', showsMap = false, trail = false, destinations = [], onSubmit, onClose,
}) {
  const formRef = useRef(null);
  const [leads, setLeads] = useState(!!targetPinId);
  const save = (values) => onSubmit({
    label: values.label.trim(),
    color: values.color || TOKEN_COLORS.PIN_DEFAULT,
    gm_only: values.gm_only,
    target_pin_id: values.target_pin_id || '',
    shows_map: values.shows_map,
    shows_trail: values.shows_trail,
  });
  const { onSubmit: submit, busy } = useFormSubmit({
    formRef, fields: PIN_FIELDS, schema: pinSchema, save, onClose, action,
  });

  return h('form', { 'data-pin-form': true, ref: formRef, onSubmit: submit, noValidate: true }, [
    h(Field, { id: 'pin-label-input', label: 'Label', required: true }, (attrs) =>
      h('input', { ...attrs, name: 'label', type: 'text', defaultValue: label, placeholder: "What's here?", autocomplete: 'off' })),
    h(Field, { id: 'pin-color-input', label: 'Color' }, ({ class: _class, ...attrs }) =>
      h('input', { ...attrs, name: 'color', type: 'color', defaultValue: color })),
    // Only offered once there is somewhere to go. On a one-map campaign
    // the field would be a disabled control and a paragraph explaining
    // a feature the GM cannot use yet.
    destinations.length > 0 && h(Field, {
      id: 'pin-target-input', label: 'Travels to',
      help: 'Moving the party through this pin switches everyone to that map and puts their tokens on the pin you chose.',
    }, (attrs) => h('select', { ...attrs, name: 'target_pin_id', defaultValue: targetPinId, onChange: (e) => setLeads(!!e.currentTarget.value) }, [
      h('option', { value: '' }, 'Nowhere - just a marker'),
      ...destinations.map((d) => h('option', { key: d.id, value: d.id, selected: d.id === targetPinId }, d.label)),
    ])),
    leads && h(LinkSwitches, { mapLabel: 'Players see the map it leads to', showsMap, trail }),
    h('div', { class: 'form-group' },
      h('label', { class: 'form-check-row' }, [
        h('input', { type: 'checkbox', id: 'pin-gm-only', name: 'gm_only', defaultChecked: gmOnly }),
        'Only visible to GMs',
      ])),
    h(FormFooter, { submitLabel, onCancel: onClose, busy }),
  ]);
}

export function showPinForm(mr, col, row) {
  if (!mr.state?.isGM?.()) return;
  openModal((close) =>
    h(Modal, { id: FORM_ID, title: 'Add pin', maxWidth: '360px', autoFocusSelector: '#pin-label-input', guardUnsaved: true, onClose: close },
      h(PinForm, {
        submitLabel: 'Add pin', action: 'add the pin', onClose: close,
        destinations: destinationOptions(mr, mr.state.activeMapId),
        onSubmit: async (values) => {
          const id = await allocateEntityId('pin', mr.state.pins);
          await mr.state.addPin({ id, col, row, ...values });
        },
      })),
  );
}

export function showEditPinForm(mr, pin) {
  if (!mr.state?.isGM?.()) return;
  const trail = showsTrail(mr.state.pins, pin);
  openModal((close) =>
    h(Modal, { id: FORM_ID, title: 'Edit pin', maxWidth: '360px', autoFocusSelector: '#pin-label-input', guardUnsaved: true, onClose: close },
      h(PinForm, {
        submitLabel: 'Save pin', action: 'save the pin',
        label: pin.label, color: pin.color || TOKEN_COLORS.PIN_DEFAULT, gmOnly: !!pin.gm_only, onClose: close,
        targetPinId: pin.target_pin_id || '',
        showsMap: !!pin.shows_map, trail,
        destinations: destinationOptions(mr, pin.map_id),
        onSubmit: async (values) => {
          await mr.state.updatePin(pin.id, values);
          const back = destinationOf(mr.state.pins, { ...pin, ...values });
          if (back?.target_pin_id !== pin.id || values.shows_trail === trail) return;
          await mr.state.updatePin(back.id, { shows_trail: values.shows_trail });
        },
      })),
  );
}

export async function removePin(mr, pinId) {
  if (!mr.state?.isGM?.()) return;
  try { await mr.state.removePin(pinId); }
  catch (err) { emitError('Failed to remove pin', err); }
}
