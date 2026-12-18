/** The controls the guide can point at. `phoneAnchor` is where a phone keeps the same part in a menu. */

/** @satisfies {Record<string, import('./guide-topics.js').GuideTarget>} */
export const AT = {
  PLATE: { anchor: 'plate', pane: 'table' },
  MAP: { anchor: 'middle', pane: 'table' },
  TOOLS: { anchor: 'map-tools', phoneAnchor: 'phone-tools', pane: 'table' },
  ADD: { anchor: 'map-add', phoneAnchor: 'phone-tools', pane: 'table' },
  SHEET: { anchor: 'sheet', pane: 'mine' },
  CARDS: { anchor: 'cards', pane: 'table' },
  DICE: { anchor: 'dice', pane: 'table' },
  STORY: { anchor: 'story', pane: 'book' },
  COMPOSER: { anchor: 'composer', pane: 'book' },
  JOURNAL: { anchor: 'journal', pane: 'book' },
  ORDER: { anchor: 'initiative', pane: 'table' },
  MARKER: { anchor: 'turn-marker', pane: 'table' },
  START_FIGHT: { anchor: 'start-combat', pane: 'table' },
  TURN_CONTROLS: { anchor: 'combat-actions', pane: 'table' },
  SCREEN: { anchor: 'screen', pane: 'mine' },
  SHOW: { anchor: 'show-paper', pane: 'mine' },
  NOTES: { anchor: 'notes', pane: 'mine' },
};
