/**
 * Pure pieces of the token form: the field spec, the Valibot schema and
 * the token object built from validated values. No DOM.
 */
import * as v from 'valibot';
import { MAP_BOUNDS } from '../../utils/schemas/world.js';
import { TOKEN_COLORS } from '../../utils/ui-constants.js';

export const TOKEN_FIELDS = Object.freeze({
  name: { id: 'token-name' },
  type: { id: 'token-type' },
  size: { id: 'token-size', type: 'int' },
  disposition: { id: 'token-disposition' },
  hp_current: { id: 'token-hp-current', type: 'int' },
  hp_max: { id: 'token-hp-max', type: 'int' },
  ac: { id: 'token-ac', type: 'int' },
  col: { id: 'token-col', type: 'int' },
  row: { id: 'token-row', type: 'int' },
  facing: { id: 'token-facing', type: 'float' },
  turn_picture: { id: 'token-turn-picture', type: 'bool' },
  elevation: { id: 'token-height', type: 'int' },
  vision_radius: { id: 'token-vision', type: 'int' },
  darkvision_radius: { id: 'token-darkvision', type: 'int' },
});

// Highest column and row index a token may sit on. Without a map the
// largest map the schema allows sets the bound.
export function positionBounds(map) {
  const cols = map?.width_cells ?? MAP_BOUNDS.cells.max;
  const rows = map?.height_cells ?? MAP_BOUNDS.cells.max;
  return { maxCol: cols - 1, maxRow: rows - 1 };
}

const optionalCount = (min, label) =>
  v.optional(v.pipe(v.number(`${label} must be a number`), v.integer(`${label} must be a whole number`), v.minValue(min, `${label} must be at least ${min}`)));

const cell = (max, label) =>
  v.pipe(v.number(`Enter a ${label.toLowerCase()}`), v.integer(`${label} must be a whole number`),
    v.minValue(0, `${label} must be 0 or more`), v.maxValue(max, `${label} must be ${max} or less on this map`));

export function tokenFormSchema({ maxCol, maxRow }, darkLabel) {
  return v.object({
    name: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter a token name')),
    hp_current: optionalCount(0, 'Current HP'),
    hp_max: optionalCount(1, 'Max HP'),
    ac: optionalCount(0, 'AC'),
    col: cell(maxCol, 'Column'),
    row: cell(maxRow, 'Row'),
    facing: v.optional(v.number('Facing must be a number of degrees')),
    elevation: v.optional(v.number('Height must be a number')),
    vision_radius: optionalCount(0, 'Sight radius'),
    darkvision_radius: optionalCount(0, `${darkLabel} radius`),
  });
}

function facingRad(deg) {
  if (deg === null || deg === undefined) return null;
  const norm = ((deg % 360) + 360) % 360;
  return (norm * Math.PI) / 180;
}

export function initialFacingDeg(token) {
  if (token?.facing === null || token?.facing === undefined || !Number.isFinite(token.facing)) return '';
  return String(((Math.round((token.facing * 180) / Math.PI) % 360) + 360) % 360);
}

function cleanAuras(auras) {
  return auras
    .filter((a) => Number(a.radius) > 0)
    .map((a) => ({ radius: Number(a.radius), color: a.color || TOKEN_COLORS.AURA_DEFAULT }));
}

function cleanVariants(variants) {
  return variants
    .filter((x) => x.label?.trim() && x.image_url?.trim())
    .map((x) => ({ label: x.label.trim(), image_url: x.image_url.trim() }));
}

function cleanTrackers(trackers) {
  return trackers
    .filter((t) => t.label?.trim())
    .map((t) => {
      const out = { label: t.label.trim(), value: Number(t.value) || 0 };
      if (t.max !== '' && t.max !== null && t.max !== undefined && Number.isFinite(Number(t.max))) {
        out.max = Number(t.max);
      }
      return out;
    });
}

/**
 * The token written on save. `extras` carries the list editors' rows,
 * the chosen colour and portrait; `show` says which stat fields exist.
 */
export function buildTokenData(values, extras, show) {
  return {
    name: values.name.trim(),
    type: values.type,
    size: values.size ?? 1,
    ...(show.hp ? { hp_current: values.hp_current ?? 0, hp_max: values.hp_max ?? 0 } : {}),
    ...(show.ac ? { ac: values.ac ?? 0 } : {}),
    col: values.col,
    row: values.row,
    facing: facingRad(values.facing),
    turn_picture: values.turn_picture === true,
    elevation: values.elevation ?? 0,
    color: extras.color,
    disposition: values.disposition,
    image_url: extras.imageUrl.trim() || null,
    auras: cleanAuras(extras.auras),
    trackers: cleanTrackers(extras.trackers),
    variants: cleanVariants(extras.variants),
    vision_radius: values.vision_radius ?? 0,
    darkvision_radius: values.darkvision_radius ?? 0,
    // Saving retires the legacy single-aura fields; `auras[]` replaces them.
    aura_radius: 0,
    aura_color: null,
  };
}
