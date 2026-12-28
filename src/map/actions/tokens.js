/**
 * Token-level map actions: visibility, HP-visibility, removal, facing reset,
 * and the "add token" dialog.
 */

import { h } from 'preact';
import { useRef, useState } from 'preact/hooks';
import * as v from 'valibot';
import { intRange } from '../../utils/form-schemas.js';
import { Modal } from '../../ui/Modal.jsx';
import { openModal } from '../../ui/modal-host.js';
import { confirm } from '../../ui/confirm-dialogs.jsx';
import { emitVttError as emitError } from '../../utils/errorHandling.js';
import { DISPOSITIONS, ENTITY_TYPES } from '../../utils/constants.js';
import { isTokenHpPublic } from '../../utils/token-visibility.js';
import { allocateEntityId } from '../../utils/stable-id.js';
import { rulesetTracksHP, rulesetHasFormField } from '../../ui/entity-form/system-fields.js';
import { SheetField, placeChosenSheet } from '../../ui/token-form/SheetField.jsx';
import { Field } from '../../ui/form-kit/Field.jsx';
import { FormFooter } from '../../ui/form-kit/FormFooter.jsx';
import { useFormSubmit } from '../../ui/form-kit/useFormSubmit.js';

export async function updateTokenSafe(mr, tokenId, updated, errorMessage) {
  try {
    await mr.state.updateToken(tokenId, updated);
    return true;
  } catch (e) {
    emitError(errorMessage, e);
    return false;
  }
}

export async function toggleTokenVisibility(mr, tokenId) {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  await updateTokenSafe(mr, tokenId, { ...token, visible: token.visible === false }, 'Failed to update token visibility');
}

export async function toggleTokenHPVisibility(mr, tokenId) {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  await updateTokenSafe(
    mr,
    tokenId,
    { ...token, show_hp: !isTokenHpPublic(token) },
    'Failed to update HP visibility',
  );
}

export function removeToken(mr, tokenId) {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  confirm(
    h('span', null, ['Remove ', h('strong', null, token.name), ' from the map?']),
    async () => {
      try {
        await mr.state.updateToken(tokenId, {});
        if (mr.selectedToken === tokenId) mr.setSelectedToken(null);
        if (mr.state.selectedToken === tokenId) mr.state.selectedToken = null;
        // Mid-combat removals must drop the initiative entry; otherwise
        // the next-turn cycle lands on a tombstoned token id.
        await mr._ui?.removeFromInitiative?.(tokenId);
      } catch (e) {
        emitError('Failed to remove token', e);
      }
    },
    {
      id: 'remove-confirm-modal', confirmId: 'remove-confirm-btn',
      title: 'Remove token', confirmText: 'Remove token', confirmClass: 'dbt--danger',
    }
  );
}

export async function clearFacing(mr, tokenId) {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  await updateTokenSafe(mr, tokenId, { ...token, facing: null }, 'Failed to clear facing');
}

function addTokenFields(showHP, showAC) {
  return {
    name: 'token-name',
    type: 'token-type',
    ...(showHP ? { hp_max: { id: 'token-hp-max', type: 'int' } } : {}),
    ...(showAC ? { ac: { id: 'token-ac', type: 'int' } } : {}),
  };
}

// hp_max is copied into hp_current, so the bounds here decide what a
// freshly placed token's health can be. A negative HP passed straight
// through before; the number input allows one.
function addTokenSchema(showHP, showAC) {
  return v.object({
    name: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter a token name')),
    ...(showHP ? { hp_max: intRange('Max HP', 0, 9999) } : {}),
    ...(showAC ? { ac: intRange('AC', 0, 99) } : {}),
  });
}

export function AddTokenForm({ mr, col, row, onClose }) {
  const systemConfig = mr.state.settings?.systemConfig;
  const showHP = rulesetTracksHP(systemConfig);
  const showAC = rulesetHasFormField(systemConfig, 'ac');
  const formRef = useRef(null);
  const [sheet, setSheet] = useState('');

  const save = async (data) => {
    if (sheet) return placeChosenSheet(mr._ui, sheet, { col, row });
    const tokenId = await allocateEntityId('tok', mr.state.tokens);
    const token = {
      ...data, id: tokenId, map_id: mr.state.activeMapId, col, row,
      ...(showHP ? { hp_current: data.hp_max } : {}),
      ...(data.type === ENTITY_TYPES.NPC ? { disposition: DISPOSITIONS.HOSTILE } : {}),
      visible: true, size: 1,
      owner_user_id: mr.state.widgetManager.userId,
    };
    return updateTokenSafe(mr, tokenId, token, 'Failed to add token');
  };
  const { onSubmit, busy } = useFormSubmit({
    formRef, fields: sheet ? {} : addTokenFields(showHP, showAC), schema: sheet ? v.object({}) : addTokenSchema(showHP, showAC),
    save, onClose, action: 'add the token',
  });

  return h('form', { id: 'add-token-form', ref: formRef, onSubmit, noValidate: true }, [
    h(SheetField, { state: mr.state, value: sheet, onChange: setSheet }),
    !sheet && h(Field, { id: 'token-name', label: 'Name', required: true }, (attrs) =>
      h('input', { ...attrs, type: 'text' })),
    !sheet && h(Field, { id: 'token-type', label: 'Type' }, (attrs) =>
      h('select', { ...attrs, class: 'form-select' }, [
        h('option', { value: ENTITY_TYPES.PC }, 'Player character'),
        h('option', { value: ENTITY_TYPES.NPC }, 'NPC or monster'),
      ])),
    !sheet && (showHP || showAC) && h('div', { class: 'form-row' }, [
      showHP && h(Field, { id: 'token-hp-max', label: 'Max HP' }, (attrs) =>
        h('input', { ...attrs, type: 'number', defaultValue: 10 })),
      showAC && h(Field, { id: 'token-ac', label: 'AC' }, (attrs) =>
        h('input', { ...attrs, type: 'number', defaultValue: 10 })),
    ]),
    h(FormFooter, { submitLabel: 'Add token', onCancel: onClose, busy }),
  ]);
}

export function showAddTokenDialog(mr, col, row) {
  openModal((close) =>
    h(Modal, {
      id: 'add-token-modal', title: 'Add token', maxWidth: '350px',
      autoFocusSelector: '#token-name',
      // Dirty once the user has typed a name (other fields have sensible
      // defaults; an empty name means they haven't started).
      isDirty: () => !!document.querySelector('#add-token-modal #token-name')?.value.trim(),
      onClose: close,
    }, h(AddTokenForm, { mr, col, row, onClose: close })),
  );
}
