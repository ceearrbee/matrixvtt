/**
 * The tour of the Table look. `anchor` names the element's `data-tour`
 * attribute, and `pane` the phone pane that element lies on.
 */

/** @typedef {{ anchor: string, pane: import('../phone-panes.js').PhonePane, title: string, body: string }} TableTourStep */

const dice = (phone) => ({
  anchor: 'dice', pane: 'table', title: 'Dice',
  body: phone ? 'Press Roll to throw. The other dice are under Options.' : 'Pick a die, then press Roll to throw it.',
});
const story = (hasComposer) => ({
  anchor: 'story', pane: 'book', title: 'The story',
  body: hasComposer ? 'Talk and rolls land here. Write in the box below it.' : 'Talk and rolls land here. Write in your chat app.',
});
const MENU = {
  anchor: 'plate', pane: 'table', title: 'Menu and guide',
  body: 'The campaign name opens the menu. Guide in that menu explains everything else.',
};

const middle = (mapClause) => ({
  anchor: 'middle', pane: 'table', title: 'The middle', body: `Everyone sees what lies here: the open book, or a map once ${mapClause} one down.`,
});

/**
 * @param {{ isGM: boolean, harm?: string, phone?: boolean, hasComposer?: boolean }} viewer
 *   `harm` is what the player's sheet calls its first harm track. `hasComposer` is false in a widget, which has no box to write in.
 * @returns {TableTourStep[]}
 */
export function tableTourFor({ isGM, harm, phone = false, hasComposer = true }) {
  const own = isGM ? [
    middle('you put'),
    { anchor: 'screen', pane: 'mine', title: 'Your screen', body: 'Players do not see these papers. Select a token to read its sheet here.' },
    { anchor: 'show-paper', pane: 'mine', title: 'Maps and handouts', body: 'Look opens a map for you alone. Put down and Show give it to everyone.' },
  ] : [
    middle('the GM puts'),
    {
      anchor: 'sheet', pane: 'mine', title: 'Your sheet',
      body: harm ? `Change your ${harm} here. Full sheet opens the rest.` : 'The parts you use most are here. Full sheet opens the rest.',
    },
    { anchor: 'cards', pane: 'table', title: 'Your cards', body: 'Press a card to play it. A card that lies lower cannot be played now and says why.' },
  ];
  return /** @type {TableTourStep[]} */ ([...own, dice(phone), story(hasComposer), MENU]);
}
