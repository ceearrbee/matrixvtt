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
  CREATURE: 'table-creature',
});

/** The hint about the map, which a tour taken with a map down makes unneeded. */
export const mapHintFor = (isGM) => (isGM ? TABLE_HINT.GM_MAP : TABLE_HINT.MAP);

/**
 * The hints this screen calls for, most urgent first.
 * @param {{ isGM: boolean, mapDown: boolean, ownToken: boolean, combatActive: boolean, npcSelected: boolean, fogOpen: boolean }} view
 * @returns {string[]}
 */
export function tableHintsTriggered({ isGM, mapDown, ownToken, combatActive, npcSelected, fogOpen }) {
  const wanted = isGM ? [
    combatActive && TABLE_HINT.GM_FIGHT,
    fogOpen && FIRST_USE_HINT.FOG,
    npcSelected && TABLE_HINT.CREATURE,
    mapDown && TABLE_HINT.GM_MAP,
  ] : [
    combatActive && TABLE_HINT.FIGHT,
    mapDown && ownToken && TABLE_HINT.MAP,
  ];
  return /** @type {string[]} */ (wanted.filter(Boolean));
}

const CREATURE = [
  { anchor: 'creature', title: 'What it can do', body: 'These are the actions of the creature you selected. Press one to use it.' },
];
// On a phone the buttons can start off screen, so the hint points at the row they slide in from.
const gmFightSteps = (phone) => [
  {
    anchor: 'initiative', title: 'Turn order',
    body: phone
      ? 'Everyone in the fight is listed here. Touch and hold a name, then drag it to change its place.'
      : 'Everyone in the fight is listed here. Drag a name to change its place.',
  },
  phone
    ? { anchor: 'initiative', title: 'Turn controls', body: 'Slide this row sideways. Previous turn steps back, and the last button ends combat for everyone.' }
    : { anchor: 'combat-actions', title: 'Turn controls', body: 'Fight has Next turn and Previous turn. End combat ends it for everyone.' },
  { anchor: 'turn-marker', title: 'End turn', body: 'This button names who has the turn. Press it to end any turn, yours or a player\'s.' },
];

const mapSteps = (phone) => [
  { anchor: 'middle', title: 'Your token', body: 'Drag your token to move it. On a keyboard, select it and use the arrow keys.' },
  { anchor: phone ? 'phone-tools' : 'map-tools', title: 'Map tools', body: phone ? 'Measure a distance or ping a spot from here.' : 'Measure a distance or ping a spot from Play.' },
];

const gmMapSteps = (phone) => [
  phone
    ? { anchor: 'phone-tools', title: 'Map tools', body: 'Open this and press Add for tokens, walls, lights and pins.' }
    : { anchor: 'map-add', title: 'Add to this map', body: 'Open Map and press Add for tokens, walls, lights and pins. Walls, lights and pins get their own button once the map has one.' },
  { anchor: 'lower', title: 'Room for the map', body: 'Lower screen folds your papers down. Raise screen brings them back.' },
];

const fightSteps = (beads) => [
  { anchor: 'initiative', title: 'Turn order', body: 'Everyone in the fight is listed here. The marked card has the turn.' },
  {
    anchor: 'turn-marker', title: 'End turn',
    body: beads
      ? 'Press this button when your turn is done. The dots are the actions you have left.'
      : 'This button names who has the turn. Press it when your own turn is done.',
  },
  { anchor: 'cards', title: 'Cards in a fight', body: 'A card that lies lower cannot be played now and says why. Press it a second time to play it anyway.' },
];

/**
 * @param {string} id a TABLE_HINT value, or FIRST_USE_HINT.FOG
 * @param {{ phone?: boolean, beads?: boolean }} [view] `beads` is whether the system counts actions in a turn
 */
export function tableHintSteps(id, { phone = false, beads = false } = {}) {
  switch (id) {
    case TABLE_HINT.MAP: return mapSteps(phone);
    case TABLE_HINT.GM_MAP: return gmMapSteps(phone);
    case TABLE_HINT.FIGHT: return fightSteps(beads);
    case TABLE_HINT.GM_FIGHT: return gmFightSteps(phone);
    case TABLE_HINT.CREATURE: return CREATURE;
    default: return FIRST_USE_STEPS[id];
  }
}
