/** The objects on the shelf, and what the shelf writes under each. Pure, so tests need no DOM. */

export const THING = Object.freeze({
  MAPS: 'maps', CARDS: 'cards', PEOPLE: 'people', NOTES: 'notes', TOOLS: 'tools', SHEET: 'sheet', JOURNAL: 'journal', GUIDE: 'guide',
});

/** The views of a phone, one for each button at its foot. */
export const VIEW = Object.freeze({ TABLE: 'table', STORY: 'story', SHEET: 'sheet', DICE: 'dice', THINGS: 'things' });

export const THING_NAMES = Object.freeze({
  [THING.MAPS]: 'Maps & handouts', [THING.CARDS]: 'Cards', [THING.PEOPLE]: 'People', [THING.NOTES]: 'Notes', [THING.TOOLS]: 'Map tools', [THING.SHEET]: 'Sheet', [THING.JOURNAL]: 'Journal', [THING.GUIDE]: 'Guide',
});

/** What the cards are called while there is nobody to play them. */
export const CHOOSE = 'Choose a character';

/**
 * A phone has the sheet at its foot, and the journal here.
 * @param {{ isGM: boolean, hasMap: boolean, hasCards?: boolean, sheetLocked?: boolean, phone?: boolean }} view
 */
export function shelfThings({ isGM, hasMap, hasCards = false, sheetLocked = false, phone = false }) {
  return [
    isGM && THING.MAPS,
    hasCards && THING.CARDS,
    !sheetLocked && THING.PEOPLE,
    isGM && THING.NOTES,
    hasMap && THING.TOOLS,
    !sheetLocked && !phone && THING.SHEET,
    phone && THING.JOURNAL,
    THING.GUIDE,
  ].filter(Boolean);
}

/** The room each object takes on the desk: from its top to its middle, and to the foot of its picture. The unit is a px at 1280 wide. */
export const THING_SIZES = Object.freeze({
  [THING.MAPS]: [50, 99], [THING.CARDS]: [46, 90], [THING.PEOPLE]: [36, 70], [THING.NOTES]: [30, 57], [THING.TOOLS]: [26, 50],
  [THING.SHEET]: [44, 94], [THING.GUIDE]: [48, 94], [THING.JOURNAL]: [44, 94],
});

/** Tells the CSS how many objects share the height of the shelf, and how tall they are together. */
export const shelfStyle = (things) => `--count: ${things.length}; --sum: ${things.reduce((sum, id) => sum + THING_SIZES[id][1], 0)}`;

const TOOL_NAMES = Object.freeze({
  measure: 'Measure', pencil: 'Pencil', line: 'Line', rect: 'Rectangle', circle: 'Circle', erase: 'Erase',
  wall: 'Walls', light: 'Lights', pin: 'Pins', connect: 'Paths',
});

/** What is in hand, in a word, or '' for the resting pointer. */
export function toolInHand(tool) {
  if (!tool || tool === 'pointer') return '';
  if (tool.startsWith('template-')) return 'Template';
  return TOOL_NAMES[tool] ?? 'Fog';
}
