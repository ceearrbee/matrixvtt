/**
 * The "Connect pins" tool. Click pin A, click pin B, then a small form asks
 * for a label, a cost and whether players see the path. Storage lives in
 * `src/state/writers/clock-path-writers.js`, drawing in `src/map/layers/paths.js`.
 */

import { h } from 'preact';
import { useRef } from 'preact/hooks';
import * as v from 'valibot';
import { Modal } from '../../ui/Modal.jsx';
import { openModal } from '../../ui/modal-host.js';
import { allocateEntityId } from '../../utils/stable-id.js';
import { Field } from '../../ui/form-kit/Field.jsx';
import { FormFooter } from '../../ui/form-kit/FormFooter.jsx';
import { useFormSubmit } from '../../ui/form-kit/useFormSubmit.js';
import { pinAt } from '../hit-test.js';

const FORM_ID = 'path-form-modal';
const PATH_FIELDS = {
  label: { id: 'path-label-input' },
  cost: { id: 'path-cost-input' },
  gm_only: { id: 'path-gm-only', type: 'bool' },
};
const pathSchema = v.object({
  label: v.pipe(v.string(), v.maxLength(40, 'Keep the label under 40 characters')),
  cost: v.pipe(v.string(), v.maxLength(20, 'Keep the cost under 20 characters')),
});

/** One click of the tool: the first pin is remembered, the second opens the form. */
export function connectPinAt(mr, x, y) {
  if (!mr.state?.isGM?.()) return;
  const mapId = mr.state.activeMapId;
  const onMap = new Map([...mr.state.pins].filter(([, pin]) => pin?.map_id === mapId));
  const pin = pinAt({ pins: onMap, x, y, cellPx: mr.state.map?.cell_px || 40, isGM: true });
  if (!pin) { mr._connectFrom = null; return; }
  if (!mr._connectFrom) {
    mr._connectFrom = pin.id;
    mr._ui?._toast?.('Now click the pin to connect it to.', 'info');
    return;
  }
  if (pin.id === mr._connectFrom) return;
  const from = mr._connectFrom;
  mr._connectFrom = null;
  mr.showPathForm?.(from, pin.id);
}

function PathForm({ onSubmit, onClose }) {
  const formRef = useRef(null);
  const save = (values) => onSubmit({
    label: (values.label ?? '').trim(),
    cost: (values.cost ?? '').trim(),
    gm_only: values.gm_only,
  });
  const { onSubmit: submit, busy } = useFormSubmit({
    formRef, fields: PATH_FIELDS, schema: pathSchema, save, onClose, action: 'add the path',
  });

  return h('form', { 'data-path-form': true, ref: formRef, onSubmit: submit, noValidate: true }, [
    h(Field, { id: 'path-label-input', label: 'Label' }, (attrs) =>
      h('input', { ...attrs, name: 'label', type: 'text', placeholder: 'Road, ferry, pass', autocomplete: 'off' })),
    h(Field, { id: 'path-cost-input', label: 'Cost', help: 'Time, supplies or risk, in your own words.' }, (attrs) =>
      h('input', { ...attrs, name: 'cost', type: 'text', placeholder: '2 days', autocomplete: 'off' })),
    h('div', { class: 'form-group' },
      h('label', { class: 'form-check-row' }, [
        h('input', { type: 'checkbox', id: 'path-gm-only', name: 'gm_only', defaultChecked: true }),
        'Only visible to GMs',
      ])),
    h(FormFooter, { submitLabel: 'Add path', onCancel: onClose, busy }),
  ]);
}

export function showPathForm(mr, fromId, toId) {
  if (!mr.state?.isGM?.()) return;
  const name = (id) => mr.state.pins.get(id)?.label || 'a pin';
  openModal((close) =>
    h(Modal, {
      id: FORM_ID, title: `Connect ${name(fromId)} to ${name(toId)}`, maxWidth: '360px',
      autoFocusSelector: '#path-label-input', guardUnsaved: true, onClose: close,
    }, h(PathForm, {
      onClose: close,
      onSubmit: async ({ label, cost, gm_only }) => {
        const id = await allocateEntityId('path', mr.state.paths);
        await mr.state.addPath({
          id, map_id: mr.state.activeMapId, from_pin_id: fromId, to_pin_id: toId,
          gm_only, ...(label && { label }), ...(cost && { cost }),
        });
      },
    })),
  );
}
