/**
 * First-use hints of the Table look: what triggers one and what it says.
 * Fog shares its steps with Classic, whose fog controls are the same.
 */
import { FIRST_USE_HINT, FIRST_USE_STEPS } from '../../first-use-hints.js';

export const TABLE_HINT = Object.freeze({
  MAP: 'table-map',
  GM_MAP: 'table-gm-map',
  FIGHT: 'table-fight',
  GM_FIGHT: 'table-gm-fight',
});

/** The hint about the map, which a tour taken with a map down makes unneeded. */
export const mapHintFor = (isGM) => (isGM ? TABLE_HINT.GM_MAP : TABLE_HINT.MAP);

/**
 * The hints this screen calls for, most urgent first. The map can wait until a fight or the fog controls are done with.
 * @param {{ isGM: boolean, mapDown: boolean, ownToken: boolean, combatActive: boolean, fogOpen: boolean }} view
 * @returns {string[]}
 */
export function tableHintsTriggered({ isGM, mapDown, ownToken, combatActive, fogOpen }) {
  const wanted = isGM ? [
    combatActive && !fogOpen && TABLE_HINT.GM_FIGHT,
    fogOpen && FIRST_USE_HINT.FOG,
    mapDown && !combatActive && !fogOpen && TABLE_HINT.GM_MAP,
  ] : [
    combatActive && TABLE_HINT.FIGHT,
    mapDown && ownToken && !combatActive && TABLE_HINT.MAP,
  ];
  return /** @type {string[]} */ (wanted.filter(Boolean));
}

const gmFightSteps = (phone) => [
  {
    anchor: 'initiative', title: 'Turn order',
    body: phone
      ? 'Everyone in the fight is listed here. Touch and hold a face, then drag it to change its place.'
      : 'Everyone in the fight is listed here. Drag a name to change its place.',
  },
  { anchor: 'turn-marker', title: 'Next turn', body: 'Press this to end any turn, yours or a player\'s. The menu beside it has Previous turn and End combat.' },
];

const mapSteps = (phone) => [
  { anchor: 'middle', title: 'Your token', body: 'Drag your token to move it. Or select it, press Move, and tap where it goes.' },
  { anchor: phone ? 'things' : 'map-tools', title: 'Map tools', body: phone ? 'They lie in here. Measure a distance or ping a spot with them.' : 'Open these to measure a distance or ping a spot.' },
];

const gmMapSteps = (phone) => [
  phone
    ? { anchor: 'things', title: 'Set up the map', body: 'Open Map tools in here for tokens, fog, walls, lights and pins.' }
    : { anchor: 'map-tools', title: 'Set up the map', body: 'Open these for tokens, fog, walls, lights and pins.' },
];

const fightSteps = (phone, beads) => [
  { anchor: 'initiative', title: 'Turn order', body: 'Everyone in the fight is listed here. The marked card has the turn.' },
  {
    anchor: 'turn-marker', title: 'End turn',
    body: beads
      ? 'Press this button when your turn is done. The dots are the actions you have left.'
      : 'This button names who has the turn. Press it when your own turn is done.',
  },
  { anchor: phone ? 'things' : 'cards', title: 'Cards in a fight', body: 'A grey line cannot be played now and says why. Press it a second time to play it anyway.' },
];

/**
 * @param {string} id a TABLE_HINT value, or FIRST_USE_HINT.FOG
 * @param {{ phone?: boolean, beads?: boolean }} [view] `beads` is whether the system counts actions in a turn
 */
export function tableHintSteps(id, { phone = false, beads = false } = {}) {
  switch (id) {
    case TABLE_HINT.MAP: return mapSteps(phone);
    case TABLE_HINT.GM_MAP: return gmMapSteps(phone);
    case TABLE_HINT.FIGHT: return fightSteps(phone, beads);
    case TABLE_HINT.GM_FIGHT: return gmFightSteps(phone);
    default: return FIRST_USE_STEPS[id];
  }
}
