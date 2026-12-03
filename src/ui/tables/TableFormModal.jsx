/**
 * TableFormModal - create/edit a rollable table with structured per-entry
 * rows. Each entry has Weight / Text / Linked item / Remove. Replaces
 * the freeform textarea + `[[item:<id>]]` parsing approach.
 */
import { h } from 'preact';
import { useState, useRef } from 'preact/hooks';
import * as v from 'valibot';
import { Modal } from '../Modal.jsx';
import { openModal } from '../modal-host.js';
import { LOG_KINDS, EVENT_TYPES } from '../../utils/constants.js';
import { saveChildEntity } from '../child-entity-crud.js';
import { allocateEntityId } from '../../utils/stable-id.js';
import { esc } from '../../utils/domHelpers.js';
import { rowKey } from '../../utils/row-key.js';
import { ItemPicker } from './ItemPicker.jsx';
import { Field } from '../form-kit/Field.jsx';
import { Section } from '../form-kit/Section.jsx';
import { FormFooter } from '../form-kit/FormFooter.jsx';
import { useFormSubmit } from '../form-kit/useFormSubmit.js';

function _initialEntries(existing) {
  const arr = Array.isArray(existing?.entries) ? existing.entries : [];
  if (arr.length === 0) return [{ _key: rowKey(), weight: 1, text: '', item_id: null }];
  return arr.map(e => ({
    _key: rowKey(),
    weight: Number(e.weight) > 0 ? Number(e.weight) : 1,
    text: typeof e.text === 'string' ? e.text : '',
    item_id: e.item_id || null,
  }));
}

function _serialise(rows) {
  return rows
    .map(r => {
      const text = (r.text ?? '').trim();
      const weight = Number(r.weight) > 0 ? Number(r.weight) : 1;
      const entry = { weight, text };
      if (r.item_id) entry.item_id = r.item_id;
      return entry;
    })
    .filter(e => e.text || e.item_id);
}

function EntryRow({ row, items, onPatch, onRemove, canRemove }) {
  return h(
    'div',
    {
      class: 'table-entry',
      style:
        'display:grid;grid-template-columns:64px 1fr 1fr auto;gap:var(--space-sm);align-items:center;margin-bottom:var(--space-sm);',
    },
    [
      h('input', {
        type: 'number',
        min: '1',
        class: 'form-input',
        'aria-label': 'Entry weight',
        'aria-describedby': 'table-weight-help',
        value: row.weight,
        onInput: e => onPatch({ weight: Math.max(1, parseInt(e.target.value) || 1) }),
      }),
      h('input', {
        type: 'text',
        class: 'form-input',
        placeholder: 'Result text',
        'aria-label': 'Entry text',
        value: row.text,
        onInput: e => onPatch({ text: e.target.value }),
      }),
      h(ItemPicker, {
        items,
        value: row.item_id,
        onChange: id => onPatch({ item_id: id }),
      }),
      h(
        'button',
        {
          type: 'button',
          class: 'dbt dbt--compact',
          'aria-label': 'Remove entry',
          title: 'Remove entry',
          disabled: !canRemove,
          onClick: onRemove,
        },
        '✕'
      ),
    ]
  );
}

const TABLE_FIELDS = Object.freeze({ name: 'table-name' });
const tableSchema = () => v.object({ name: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter a table name')) });

function TableForm({ ui, editId, onClose }) {
  const existing = editId ? ui.state.tables.get(editId) : null;
  const isEdit = !!existing;
  const [rows, setRows] = useState(_initialEntries(existing));
  const [entriesError, setEntriesError] = useState('');
  const formRef = useRef(null);
  const items = ui.state.items;

  const patchRow = (i, patch) =>
    setRows(rs => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const removeRow = i => setRows(rs => rs.filter((_, idx) => idx !== i));
  const addRow = () => setRows(rs => [...rs, { _key: rowKey(), weight: 1, text: '', item_id: null }]);

  const save = async ({ name }) => {
    const entries = _serialise(rows);
    setEntriesError(entries.length === 0 ? 'Add at least one entry with text or a linked item.' : '');
    if (entries.length === 0) return false;
    const id = editId ?? (await allocateEntityId('table', ui.state.tables));
    const ok = await saveChildEntity(ui, {
      eventType: EVENT_TYPES.TABLE,
      id,
      entity: { name, entries },
      noun: 'table',
      verb: isEdit ? 'update' : 'create',
    });
    if (!ok) return false;
    if (!isEdit) ui._log?.(LOG_KINDS.DICE, `Table created: <b>${esc(name)}</b> (${entries.length} entries)`);
  };

  const { onSubmit, busy } = useFormSubmit({
    formRef, fields: TABLE_FIELDS, schema: tableSchema(), save, onClose,
    action: isEdit ? 'save the table' : 'add the table',
  });

  return h('form', { id: 'table-form', ref: formRef, onSubmit, noValidate: true }, [
    h(Field, { id: 'table-name', label: 'Table name', required: true }, (attrs) =>
      h('input', { type: 'text', ...attrs, placeholder: 'e.g. Random Encounter', defaultValue: existing?.name ?? '' })),
    h(Section, { title: 'Entries' }, [
      h('p', { id: 'table-weight-help', class: 'form-hint' },
        'Weight sets how often an entry comes up. Weight 2 is twice as likely as weight 1.'),
      h(
        'div',
        {
          class: 'table-entries',
          'data-table-entries': true,
          'aria-hidden': 'true',
          style:
            'display:grid;grid-template-columns:64px 1fr 1fr auto;gap:var(--space-sm);align-items:center;font-size:var(--font-size-xs);color:var(--color-text-secondary);margin-bottom:var(--space-xs);',
        },
        ['Weight', 'Text', 'Linked item', '']
      ),
      ...rows.map((row, i) =>
        h(EntryRow, {
          key: row._key ?? i,
          row,
          items,
          onPatch: patch => patchRow(i, patch),
          onRemove: () => removeRow(i),
          canRemove: rows.length > 1,
        })
      ),
      entriesError && h('p', { class: 'form-error', role: 'alert' }, entriesError),
      h(
        'button',
        {
          type: 'button',
          class: 'dbt dbt--sm',
          'data-add-entry': true,
          onClick: addRow,
          style: 'margin-top:var(--space-sm);',
        },
        'Add entry'
      ),
    ]),
    h(FormFooter, { submitLabel: 'Save table', submitId: 'table-submit', onCancel: onClose, busy }),
  ]);
}

export function showTableForm(ui, editId = null) {
  const existing = editId ? ui.state.tables.get(editId) : null;
  const isEdit = !!existing;

  return openModal((close) =>
    h(Modal, {
      id: 'table-form-modal',
      title: isEdit ? 'Edit table' : 'New table',
      autoFocusSelector: '#table-name',
      guardUnsaved: true,
      onClose: close,
    }, h(TableForm, { ui, editId, onClose: close })),
  );
}

