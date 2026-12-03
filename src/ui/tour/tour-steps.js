/**
 * The two guided tours. `anchor` names the element's `data-tour`
 * attribute; a step whose element is not on screen is skipped.
 */

const COMPOSER = {
  anchor: 'composer',
  title: 'Chat',
  body: 'Type here to talk to everyone in the campaign. Pick Say, Describe or Out of character to set how your message reads.',
};

const DICE = {
  anchor: 'dice',
  title: 'Dice',
  body: 'Open the dice tools to roll d4 to d20 with a modifier. Each roll lands in the chat log.',
};

export const GM_TOUR = Object.freeze([
  {
    anchor: 'map',
    title: 'The map',
    body: 'The active map and its tokens show here. Players see the same map you do.',
  },
  {
    anchor: 'next-steps',
    title: 'Next steps',
    body: 'This row lists what is left to set up, such as adding a map and inviting players. Each button starts that step.',
  },
  {
    anchor: 'map-setup',
    title: 'Map setup',
    body: 'Map setup holds walls, lights, pins, tokens and fog. Open it on the map toolbar when you build a scene.',
  },
  COMPOSER,
  DICE,
  {
    anchor: 'menu',
    title: 'Menu',
    body: 'Settings, Invite players and the command search are here. You can take this tour again from Help.',
  },
]);

export const PLAYER_TOUR = Object.freeze([
  {
    anchor: 'map',
    title: 'The map',
    body: 'The active map and every token on it show here. The GM chooses which map is active.',
  },
  {
    anchor: 'companion',
    title: 'Sheet and party',
    body: 'Your character sheet, items and the party roster are in these tabs. A Combat tab joins them when combat starts.',
  },
  COMPOSER,
  DICE,
  {
    anchor: 'menu',
    title: 'Menu',
    body: 'Settings, keyboard shortcuts and help are here. You can take this tour again from Help.',
  },
]);

/** @param {boolean} isGM */
export function tourStepsFor(isGM) {
  return isGM ? GM_TOUR : PLAYER_TOUR;
}
