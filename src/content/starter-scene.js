export const STARTER_SCENE = Object.freeze({
  map: Object.freeze({
    name: 'The Old Cellar',
    tile: 'cobble',
    widthCells: 12,
    heightCells: 9,
  }),
  revealedColumns: 5,
  npcs: Object.freeze([
    Object.freeze({
      name: 'Mara, cellar keeper',
      hp: 8,
      col: 2,
      row: 4,
      notes: 'Runs the cellar and is tired of the noise. Offers 20 silver to whoever clears the stores. Replace this note with your own.',
    }),
    Object.freeze({
      name: 'Cellar rat',
      hp: 3,
      col: 9,
      row: 5,
      notes: 'A big, hungry rat nesting under the loose stone. Bites when cornered. Use your system\'s stats for a small animal.',
    }),
  ]),
  foeCells: Object.freeze([
    Object.freeze({ col: 4, row: 6 }),
    Object.freeze({ col: 9, row: 5 }),
  ]),
  handout: Object.freeze({
    title: 'Sample read-aloud: the cellar steps',
    content: [
      'The steps end at a low stone room. Barrels line the west wall and the air smells of damp earth and apples. Lamplight reaches about four paces. Past it, something scratches at wood.',
      '',
      'A woman in a leather apron looks up from a ledger. "You came quickly," she says. "Mind the east side. Something has been in the stores for three nights, and it is not the cat."',
    ].join('\n'),
  }),
  pin: Object.freeze({
    label: 'GM note: a loose stone hides the way into the stores',
    col: 10,
    row: 2,
  }),
});
