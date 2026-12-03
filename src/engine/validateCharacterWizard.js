/**
 * Validate the optional `character_wizard` block: ordered steps, each
 * either a list of fields or an `attributes` step built from the ruleset's
 * attributes. Errors are pushed onto the caller's list.
 */

const FIELD_KINDS = new Set(['text', 'number']);

const isNumberList = (list) => Array.isArray(list) && list.every((n) => typeof n === 'number');

function validateField(f, path, ids, errors) {
  if (!f?.id) errors.push(`${path}.id is required`);
  if (!f?.label) errors.push(`${path}.label is required`);
  if (!FIELD_KINDS.has(f?.kind)) errors.push(`${path}.kind must be one of ${[...FIELD_KINDS].join(', ')}`);
  if (f?.append_field !== undefined && !ids.has(f.append_field)) {
    errors.push(`${path}.append_field must name another wizard field id`);
  }
}

function validateStep(step, path, ids, errors) {
  if (!step?.id) errors.push(`${path}.id is required`);
  if (!step?.label) errors.push(`${path}.label is required`);
  if (step?.kind === 'attributes') {
    if (step.default !== undefined && typeof step.default !== 'number') {
      errors.push(`${path}.default must be a number`);
    }
    if (step.standard_array !== undefined && !isNumberList(step.standard_array)) {
      errors.push(`${path}.standard_array must be an array of numbers`);
    }
  } else if (!Array.isArray(step?.fields)) {
    errors.push(`${path}.fields must be an array`);
  } else if (step.fields.length === 0) {
    errors.push(`${path}.fields must not be empty`);
  } else {
    step.fields.forEach((f, i) => validateField(f, `${path}.fields[${i}]`, ids, errors));
  }
}

export function validateCharacterWizard(block, errors) {
  if (typeof block !== 'object' || block === null || Array.isArray(block)) {
    errors.push('character_wizard must be an object');
    return;
  }
  if (!Array.isArray(block.steps)) {
    errors.push('character_wizard.steps must be an array');
    return;
  }
  if (block.steps.length === 0) {
    errors.push('character_wizard.steps must not be empty');
    return;
  }
  const ids = new Set(block.steps.flatMap((s) => (Array.isArray(s?.fields) ? s.fields.map((f) => f?.id) : [])));
  block.steps.forEach((step, i) => validateStep(step, `character_wizard.steps[${i}]`, ids, errors));
}
