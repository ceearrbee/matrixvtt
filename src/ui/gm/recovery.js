/**
 * What a full recovery changes on a sheet or a token, read from the
 * ruleset's harm model. Pure: the caller writes the patch.
 */

const noBoxes = (boxes) => (Array.isArray(boxes) ? boxes.map(() => false) : boxes);
const anyTicked = (boxes) => Array.isArray(boxes) && boxes.some(Boolean);

/** Stress is one flat array (a token, an older sheet) or boxes per named track. */
function clearedStress(stress) {
  if (Array.isArray(stress)) return anyTicked(stress) ? noBoxes(stress) : null;
  if (!stress || typeof stress !== 'object') return null;
  if (!Object.values(stress).some(anyTicked)) return null;
  return Object.fromEntries(Object.entries(stress).map(([name, boxes]) => [name, noBoxes(boxes)]));
}

/** The numbers hit points and the model's other tracks keep, as current and max field pairs. */
function pools(systemConfig) {
  const harm = systemConfig?.harm_model;
  const named = harm?.type === 'pool' ? [harm.track_key] : harm?.type === 'tracks' ? harm.tracks : [];
  const sections = systemConfig?.character_sheet?.sections ?? [];
  const found = sections
    .filter((s) => s.kind === 'resource_track' && named.includes(s.id))
    .map((s) => ({ label: s.label ?? s.id, current: s.current_field ?? 'hp_current', max: s.max_field ?? 'hp_max' }));
  // A ruleset may leave hit points off its sheet, and a token can still carry them.
  return found.some((p) => p.current === 'hp_current') ? found : [...found, { label: 'HP', current: 'hp_current', max: 'hp_max' }];
}

function refilledSlots(slots) {
  if (!slots || typeof slots !== 'object') return null;
  if (!Object.values(slots).some((slot) => slot?.used > 0)) return null;
  return Object.fromEntries(Object.entries(slots).map(([level, slot]) => [level, { ...slot, used: 0 }]));
}

/**
 * @param {any} systemConfig the active ruleset
 * @param {Record<string, any>} source a sheet or a token
 * @param {{ slots?: boolean }} [options] `slots: false` leaves spell slots and `rest_clears` alone, for healing
 * @returns {{ patch: Record<string, any>, restored: string[] }} the fields to write and what they put right
 */
export function recoveryPatch(systemConfig, source, { slots: refillSlots = true } = {}) {
  const patch = /** @type {Record<string, any>} */ ({});
  const restored = [];
  const restore = (label, fields) => {
    Object.assign(patch, fields);
    if (!restored.includes(label)) restored.push(label);
  };
  const harm = systemConfig?.harm_model;

  for (const { label, current, max } of pools(systemConfig)) {
    if (Number.isFinite(source[max]) && source[current] !== source[max]) restore(label, { [current]: source[max] });
  }
  if (harm?.type === 'stress') {
    const stress = clearedStress(source.stress);
    if (stress) restore('stress', { stress });
  }
  if (harm?.type === 'wounds' && harm.count_field && source[harm.count_field] > 0) {
    restore('wounds', { [harm.count_field]: 0 });
    if (Array.isArray(source.conditions) && source.conditions.includes(harm.out_condition)) {
      patch.conditions = source.conditions.filter((c) => c !== harm.out_condition);
    }
  }
  const slots = refillSlots ? refilledSlots(source.spell_slots) : null;
  if (slots) restore('spell slots', { spell_slots: slots });
  const ends = (key) => refillSlots && (systemConfig?.rest_clears ?? []).includes(key);
  if (Array.isArray(source.conditions) && source.conditions.some(ends)) {
    patch.conditions = (patch.conditions ?? source.conditions).filter((c) => !ends(c));
    if (source.condition_durations) {
      patch.condition_durations = Object.fromEntries(Object.entries(source.condition_durations).filter(([key]) => !ends(key)));
    }
  }
  return { patch, restored };
}
