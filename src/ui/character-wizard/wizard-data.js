/**
 * Pure data for the character wizard: which steps a ruleset asks for, the
 * per-step number schema, and the character object built from the answers.
 */
import * as v from 'valibot';
import { intRange } from '../../utils/form-schemas.js';
import { ENTITY_TYPES } from '../../utils/constants.js';

const FALLBACK_STEPS = [
  { id: 'name', label: 'Name and basics', fields: [{ kind: 'text', id: 'name', label: 'Name' }] },
  { id: 'attributes', label: 'Attributes', kind: 'attributes' },
];

/** One declared field in the wizard's internal shape. */
function toField(f) {
  return {
    key: f.id,
    label: f.label,
    type: f.kind === 'number' ? 'int' : 'text',
    min: f.min,
    max: f.max,
    default: f.default,
    appendField: f.append_field,
    copyTo: f.copy_to,
  };
}

/** An attributes step asks for every ruleset attribute, filled with the default. */
function attributeFields(step, ruleset) {
  const attrs = Array.isArray(ruleset?.attributes) ? ruleset.attributes : [];
  return attrs.map((a) => ({
    key: a.key,
    label: a.label,
    type: 'int',
    min: a.min ?? 0,
    max: a.max,
    default: step.default ?? a.min ?? 0,
  }));
}

function expandSteps(declared, ruleset) {
  return declared
    .map((step) => ({
      id: step.id,
      label: step.label,
      kind: step.kind,
      standardArray: step.standard_array,
      fields: step.kind === 'attributes'
        ? attributeFields(step, ruleset)
        : (Array.isArray(step.fields) ? step.fields.map(toField) : []),
    }))
    .filter((s) => s.fields.length > 0);
}

/**
 * Return wizard steps for a ruleset. A ruleset's `character_wizard` block
 * declares them; without a usable block the wizard asks for a name and the
 * ruleset's attributes, so it always has at least one field to open on.
 * @param {object} [ruleset] - active ruleset JSON (settings.systemConfig)
 * @returns {{ id: string, label: string, kind?: string, standardArray?: number[], fields: {key: string, label: string, type: string, min?: number, max?: number, default?: number, appendField?: string, copyTo?: string}[] }[]}
 */
export function getWizardSteps(ruleset) {
  const declared = ruleset?.character_wizard?.steps;
  const steps = Array.isArray(declared) ? expandSteps(declared, ruleset) : [];
  return steps.length > 0 ? steps : expandSteps(FALLBACK_STEPS, ruleset);
}

const isBlank = (value) => value === null || value === undefined || value === '';

/** "Ranger" and 3 give "Ranger 3". Text that already holds a number is left as typed. */
function withAppended(text, extra) {
  if (!text || isBlank(extra) || /\d/.test(text)) return text;
  return `${text} ${extra}`;
}

/**
 * Merge wizard form data into a partial character object. Blank fields
 * take their declared default, and attributes land under `attributes`.
 * @param {object} data
 * @param {object} [ruleset] - active ruleset JSON (settings.systemConfig)
 * @returns {object}
 */
export function buildCharacterFromWizardData(data, ruleset) {
  const character = { attributes: {}, inventory_ids: [], type: ENTITY_TYPES.PC };
  const steps = getWizardSteps(ruleset);
  const byKey = Object.fromEntries(steps.flatMap((s) => s.fields).map((f) => [f.key, f]));
  const valueOf = (f) => data[f.key] ?? f.default ?? (f.type === 'text' ? '' : null);
  for (const step of steps) {
    for (const f of step.fields) {
      if (step.kind === 'attributes') {
        character.attributes[f.key] = valueOf(f);
        continue;
      }
      let value = valueOf(f);
      if (f.appendField) value = withAppended(value, valueOf(byKey[f.appendField]));
      character[f.key] = value;
      if (f.copyTo) character[f.copyTo] = value;
    }
  }
  return character;
}

/**
 * Number rules for one step: each int field stays inside its declared
 * bounds. A blank field passes, and `buildCharacterFromWizardData` fills
 * the sheet default.
 * @param {{fields: {key: string, label: string, type: string, min?: number, max?: number}[]}} step
 */
export function wizardStepSchema(step) {
  const entries = step.fields
    .filter((f) => f.type === 'int')
    .map((f) => [f.key, intRange(f.label, f.min, f.max)]);
  return v.object(Object.fromEntries(entries));
}

/** FormReader field map for one step: `wiz-<key>` ids, ints parsed. */
export function stepFields(step) {
  return Object.fromEntries(step.fields.map((f) => [
    f.key, f.type === 'int' ? { id: `wiz-${f.key}`, type: 'int' } : `wiz-${f.key}`,
  ]));
}

/** True once any step has kept a non-blank answer. */
export function hasSavedValues(data) {
  return Object.values(data).some((val) => val !== '' && val !== undefined && val !== null);
}
