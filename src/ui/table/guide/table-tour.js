/**
 * The tour of the Table look. `anchor` names the element's `data-tour`
 * attribute, and `pane` the phone pane that element lies on.
 */

/** @typedef {{ anchor: string, pane: import('../phone-panes.js').PhonePane, title: string, body: string }} TableTourStep */

const dice = (phone) => ({
  anchor: 'dice', pane: 'table', title: 'Dice',
  body: `${phone ? 'Open them here and press one' : 'Press a die'} to throw it. Options has the rest, such as several dice at once.`,
});
const LOWER = 'A grey line cannot be played now and says why.';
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
    !phone && { anchor: 'shelf', pane: 'table', title: 'Your things', body: 'Press one to open it. Players do not see your maps and notes.' },
    phone
      ? { anchor: 'things', pane: 'table', title: 'Your things', body: 'Maps, handouts, people, notes and map tools lie in here. Players do not see your maps and notes.' }
      : { anchor: 'show-paper', pane: 'table', title: 'Maps & handouts', body: 'Look opens a map for you alone. Put down and Show give it to everyone.' },
  ] : [
    middle('the GM puts'),
    {
      anchor: 'sheet', pane: 'table', title: 'Your sheet',
      body: harm ? `Press it to change your ${harm} and see the rest.` : 'Press it to see your whole character.',
    },
    { anchor: phone ? 'things' : 'cards', pane: 'table', title: 'Your cards', body: `${phone ? 'They lie in here.' : 'Open them to see what you can do.'} ${LOWER}` },
  ];
  return /** @type {TableTourStep[]} */ ([...own, dice(phone), story(hasComposer), MENU].filter(Boolean));
}
