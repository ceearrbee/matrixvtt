/** The controls the guide can point at. `phoneAnchor` is where a phone keeps the same part in a menu. */

/** @satisfies {Record<string, import('./guide-topics.js').GuideTarget>} */
export const AT = {
  PLATE: { anchor: 'plate', pane: 'table' },
  MAP: { anchor: 'middle', pane: 'table' },
  TOOLS: { anchor: 'map-tools', phoneAnchor: 'things', pane: 'table' },
  SHEET: { anchor: 'sheet', pane: 'table' },
  CARDS: { anchor: 'cards', phoneAnchor: 'things', pane: 'table' },
  DICE: { anchor: 'dice', pane: 'table' },
  STORY: { anchor: 'story', pane: 'book' },
  COMPOSER: { anchor: 'composer', pane: 'book' },
  JOURNAL: { anchor: 'journal', pane: 'book' },
  ORDER: { anchor: 'initiative', pane: 'table' },
  MARKER: { anchor: 'turn-marker', pane: 'table' },
  START_FIGHT: { anchor: 'start-combat', pane: 'table' },
  SHOW: { anchor: 'show-paper', phoneAnchor: 'things', pane: 'table' },
  PEOPLE: { anchor: 'people', phoneAnchor: 'things', pane: 'table' },
  NOTES: { anchor: 'notes', phoneAnchor: 'things', pane: 'table' },
};
