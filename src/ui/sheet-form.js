/** The sheet as a printed form, for the Table look: the order of its parts and what its attribute boxes print. */
const TRACKS = ['resource_track', 'box_track', 'stress_boxes', 'wounds'];

function rankOf(section) {
  const { kind, label, collapsed } = section ?? {};
  if (kind === 'attributes') return 0;
  if (kind === 'stat_grid' && !label) return 1;
  if (TRACKS.includes(kind)) return 2;
  if (collapsed) return 6;
  if (kind === 'play_actions' || kind === 'action_list' || kind === 'actions') return 3;
  return kind === 'conditions' ? 4 : 5;
}

/** Attributes are the boxes at the top of the form, so they are never folded away. */
export function inFormOrder(sections) {
  return sections
    .map((s) => (s?.kind === 'attributes' ? { ...s, collapsed: false } : s))
    .sort((a, b) => rankOf(a) - rankOf(b));
}

/** A key of up to three letters is the system's own short name: Str, DX. */
export function printedName(key, label) {
  if (key.length > 3) return label;
  return key.length < 3 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1);
}

/** The narrowest sheet has room for about 36 letters in one row of boxes. */
export function attributeColumns(names) {
  const longest = Math.max(0, ...names.map((n) => n.length));
  return names.length <= 6 && names.length * longest <= 36 ? names.length : 3;
}
