/** The showcase campaign on its first evening: nobody has a character, no fight runs, and the keep lies in fog. */
import { buildShowcase } from '../showcase/index.js';

const isPlayerToken = (t) => t.type === 'pc';

/** Takes what `buildShowcase` takes. */
export function buildPlaythrough(room) {
  const base = buildShowcase(room);
  return {
    ...base,
    settings: { ...base.settings, name: 'Playthrough: The Sunken Keep' },
    characters: base.characters.map((c) => ({ ...c, player_user_id: null, hp_current: c.hp_max, conditions: [] })),
    tokens: base.tokens.filter((t) => !isPlayerToken(t)).map((t) => (t.id === 'tok-orc-2' ? { ...t, conditions: [] } : t)),
    initiative: { active: false, round: 0, current_index: 0, order: [] },
    fog: { ...base.fog, 'map-keep': { mode: 'hidden', revealed: [] } },
    templates: [],
    drawings: [],
    guideProgress: [],
    handouts: base.handouts.map((ho) => ({ ...ho, visible_to_players: false, given_to: null })),
  };
}
