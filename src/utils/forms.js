import * as v from 'valibot';

/**
 * Form field reading helper. Accepts multiple candidate IDs so callers stay
 * resilient to markup renames.
 */
export class FormReader {
  constructor(modal) {
    this.modal = modal;
  }

  getField(...ids) {
    for (const id of ids) {
      const field = this.modal.querySelector(`#${id}`);
      if (field) return field.value || '';
    }
    return '';
  }

  getInt(...ids) {
    const value = this.getField(...ids);
    return parseInt(value) || 0;
  }

  getCheckbox(...ids) {
    for (const id of ids) {
      const field = this.modal.querySelector(`#${id}`);
      if (field) return field.checked;
    }
    return false;
  }

  getSelect(...ids) {
    return this.getField(...ids);
  }

  collect(schema, options = { nullify: true }) {
    const data = {};
    for (const [prop, config] of Object.entries(schema)) {
      const ids = resolveIds(config);
      const type = config.type || 'text';
      const value = readField(this, type, ids);
      data[prop] = options.nullify && value === '' ? null : value;
    }
    return data;
  }

  /**
   * Read the fields described by `fields` from the DOM, validate the collected
   * object against the Valibot `schema`, and return `{ values, errors }`.
   *
   * `fields` is `{ [prop]: { id | ids, type } }` - it drives DOM reading (and
   * the bool/int/float coercion `collect` uses) and is reused by
   * `applyFieldErrors` to locate each input. `errors` is `{ [prop]: message }`
   * and only contains failing keys (empty on success). `values` matches
   * `collect`'s output (coerced, blank strings nullified) regardless of the
   * validation outcome.
   *
   * Blank numeric inputs are passed to Valibot as `undefined` (not `0`) so a
   * required numeric field fails the `v.number()` type check ("required")
   * rather than a misleading min-bound message. A numeric input that was
   * typed into but cannot be read reaches Valibot as the raw text, so the
   * type check rejects it. Either way - blank or unreadable - the entry
   * in `values` is `null` rather than `getInt`'s 0: `values` never
   * claims a number the validation pass did not see, and a `?? default`
   * downstream fires the way its author meant it to. A typed 0 is still
   * a 0.
   */
  validate(fields, schema) {
    const values = {};
    const input = {};
    for (const [prop, config] of Object.entries(fields)) {
      const ids = resolveIds(config);
      const type = config.type || 'text';
      const value = readField(this, type, ids);
      const forSchema = readForValidation(this, type, ids);
      const numeric = type === 'int' || type === 'float';
      // Blank (undefined) and unreadable (the raw text) both mean the
      // field holds no number.
      const noNumber = numeric && typeof forSchema !== 'number';
      values[prop] = value === '' || noNumber ? null : value;
      input[prop] = forSchema;
    }
    const result = v.safeParse(schema, input);
    const errors = {};
    if (!result.success) {
      for (const issue of result.issues) {
        const key = issue.path?.[0]?.key;
        if (key && !(key in errors)) errors[key] = issue.message;
      }
    }
    return { values, errors };
  }
}

function resolveIds(config) {
  if (typeof config === 'string') return [config];
  if (Array.isArray(config.ids)) return config.ids;
  return [config.id];
}

// A blank number reads as untouched, so a required field fails with
// "required" rather than a misleading min-bound message. A number that
// was typed into but cannot be read reaches the schema as the raw text,
// so the type check rejects it - passing `undefined` there let a typo
// through an optional field and then persist as `getInt`'s 0.
function readForValidation(form, type, ids) {
  if (type === 'bool') return form.getCheckbox(...ids);
  const raw = form.getField(...ids);
  if (type === 'int' || type === 'float') {
    if (raw.trim() === '') return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : raw;
  }
  return raw;
}

/**
 * Render the current `errors` map onto the form DOM. Sets `aria-invalid`,
 * `aria-describedby`, `.field--invalid` on each invalid input, and inserts
 * (or removes) a sibling `<div role="alert">` with the message. Focuses the
 * first invalid input.
 */
export function applyFieldErrors(modal, errors, schema) {
  let firstInvalid = null;
  for (const [prop, config] of Object.entries(schema)) {
    const ids = resolveIds(config);
    let input = null;
    for (const id of ids) {
      input = modal.querySelector(`#${id}`);
      if (input) break;
    }
    if (!input) continue;
    const errorId = `${input.id}-error`;
    const existing = modal.querySelector(`#${errorId}`);
    const msg = errors[prop];
    if (msg) {
      input.setAttribute('aria-invalid', 'true');
      setDescribedBy(input, errorId, true);
      input.classList.add('field--invalid');
      if (existing) {
        existing.textContent = msg;
      } else {
        const div = document.createElement('div');
        div.id = errorId;
        div.className = 'form-error';
        div.setAttribute('role', 'alert');
        div.textContent = msg;
        input.insertAdjacentElement('afterend', div);
      }
      if (!firstInvalid) firstInvalid = input;
    } else {
      input.removeAttribute('aria-invalid');
      setDescribedBy(input, errorId, false);
      input.classList.remove('field--invalid');
      existing?.remove();
    }
  }
  // A field inside a closed fold cannot take the focus.
  const fold = firstInvalid?.closest('details');
  if (fold) fold.open = true;
  firstInvalid?.focus();
}

// Adds or removes one id in aria-describedby and keeps the others, such
// as a help line.
function setDescribedBy(input, id, present) {
  const ids = (input.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== id);
  if (present) ids.push(id);
  if (ids.length > 0) input.setAttribute('aria-describedby', ids.join(' '));
  else input.removeAttribute('aria-describedby');
}

function readField(form, type, ids) {
  if (type === 'int') return form.getInt(...ids);
  if (type === 'bool') return form.getCheckbox(...ids);
  if (type === 'float') return parseFloat(form.getField(...ids)) || 0;
  return form.getField(...ids);
}



/**
 * Builds a modal form's submit handler: read, validate, save, close.
 * Returns the submit handler.
 *
 * `flush` lets a visual-editor toggle sync its content back into the
 * textarea before the read; `required` maps a field key to the label
 * used in the "X is required" message; `persist` returning `false`
 * keeps the modal open so the user can fix whatever failed.
 *
 * @param {object} opts
 * @param {() => Element} opts.root         the form's container, read lazily
 * @param {object} opts.fields              FormReader.collect() spec
 * @param {Record<string, string>} [opts.required]
 * @param {() => void} [opts.flush]
 * @param {(values: any) => any} opts.persist
 * @param {() => void} opts.onClose
 * @param {(msg: string, kind: string) => void} opts.toast
 */
export function bindModalSubmit({
  root, fields, required = {}, flush, persist, onClose, toast,
}) {
  return async () => {
    flush?.();
    const values = new FormReader(root()).collect(fields);
    for (const [key, label] of Object.entries(required)) {
      if (String(values[key] ?? '').trim()) continue;
      toast(`${label} is required`, 'error');
      return;
    }
    if (await persist(values) === false) return;
    onClose();
  };
}
