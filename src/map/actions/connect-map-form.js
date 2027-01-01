/** Connects another map to the one on show: pick the map and the side it lies on. */
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import * as v from 'valibot';
import { Modal } from '../../ui/Modal.jsx';
import { openModal } from '../../ui/modal-host.js';
import { Field } from '../../ui/form-kit/Field.jsx';
import { FormFooter } from '../../ui/form-kit/FormFooter.jsx';
import { useFormSubmit } from '../../ui/form-kit/useFormSubmit.js';
import { LinkSwitches, LINK_FIELDS } from './link-switches.js';
import { SIDES, connectableMaps } from '../connected-maps.js';

const FIELDS = { map: { id: 'connect-map-input' }, side: { id: 'connect-side-input' }, ...LINK_FIELDS };
const schema = v.object({ map: v.string(), side: v.picklist(SIDES), shows_map: v.boolean(), shows_trail: v.boolean() });
const SIDE_LABELS = { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };

function ConnectMapForm({ maps, onSubmit, onClose }) {
  const formRef = useRef(null);
  const { onSubmit: submit, busy } = useFormSubmit({
    formRef, fields: FIELDS, schema, save: onSubmit, onClose, action: 'connect the maps',
  });
  return h('form', { ref: formRef, onSubmit: submit, noValidate: true }, [
    h(Field, { id: FIELDS.map.id, label: 'Map' }, (attrs) => h('select', { ...attrs, name: 'map' },
      maps.map(([id, map]) => h('option', { key: id, value: id }, map.name || 'Untitled map')))),
    h(Field, {
      id: FIELDS.side.id, label: 'Side',
      help: 'Both maps get a pin in the middle of the sides that meet. Only GMs see the pins.',
    }, (attrs) => h('select', { ...attrs, name: 'side', defaultValue: 'right' },
      SIDES.map((side) => h('option', { key: side, value: side, selected: side === 'right' }, SIDE_LABELS[side])))),
    h(LinkSwitches, { mapLabel: 'Players see each map from the other' }),
    h(FormFooter, { submitLabel: 'Connect', onCancel: onClose, busy }),
  ]);
}

export function showConnectMapForm(state) {
  if (!state?.isGM?.()) return;
  const maps = connectableMaps(state);
  if (maps.length === 0) return;
  const { activeMapId } = state;
  const name = state.maps.get(activeMapId).name || 'this map';
  openModal((close) =>
    h(Modal, { id: 'connect-map-modal', title: `Connect a map to ${name}`, maxWidth: '360px', onClose: close },
      h(ConnectMapForm, { maps, onClose: close, onSubmit: ({ map, side, ...shown }) => state.connectMaps(activeMapId, map, side, shown) })));
}
