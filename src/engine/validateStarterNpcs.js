/**
 * Validate a ruleset's optional `starter_npcs`: the sample foes the starter
 * scene places instead of its generic NPCs. Each entry is a name, optional
 * notes, optional generic hit points and the ruleset's own NPC fields.
 */

const RESERVED_FIELDS = ['id', 'type', 'name', 'notes', 'is_hidden', 'hp_current', 'hp_max'];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateEntry(entry, path, errors) {
  if (!isPlainObject(entry)) {
    errors.push(`${path} must be an object`);
    return;
  }
  if (typeof entry.name !== 'string' || entry.name.length === 0) {
    errors.push(`${path}.name is required`);
  }
  if (entry.notes !== undefined && typeof entry.notes !== 'string') {
    errors.push(`${path}.notes must be a string`);
  }
  if (entry.hp !== undefined && !(Number.isInteger(entry.hp) && entry.hp >= 1)) {
    errors.push(`${path}.hp must be a whole number of at least 1`);
  }
  if (entry.fields === undefined) return;
  if (!isPlainObject(entry.fields)) {
    errors.push(`${path}.fields must be an object`);
    return;
  }
  for (const key of RESERVED_FIELDS) {
    if (key in entry.fields) errors.push(`${path}.fields.${key} is set by the scene, use name, notes or hp`);
  }
}

export function validateStarterNpcs(list, errors) {
  if (!Array.isArray(list) || list.length === 0) {
    errors.push('starter_npcs must be a non-empty array');
    return;
  }
  list.forEach((entry, i) => validateEntry(entry, `starter_npcs[${i}]`, errors));
}
