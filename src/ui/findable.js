/**
 * What a player may find by name. The palette and wikilinks both read
 * these, so a link never names what a search hides. The GM finds all.
 */
import { canReadPage } from '../state/reader.js';
import { classifyItems } from './items/classify.js';

const entriesOf = (collection) => [...(collection ?? [])];

/** A player finds the creatures they control, as in the party list. */
export function findableNpcs(state) {
  const npcs = entriesOf(state.npcs);
  if (state.isGM?.()) return npcs;
  const me = state.widgetManager?.userId;
  return npcs.filter(([, npc]) => !!npc?.controlled_by && npc.controlled_by === me);
}

/** A player finds what a character carries. Loose and on-map items are the GM's. */
export function findableItems(state) {
  const items = entriesOf(state.items);
  if (state.isGM?.()) return items;
  const { byCharacter } = classifyItems({ state });
  return items.filter(([id]) => byCharacter.has(id));
}

export function findablePages(state) {
  return entriesOf(state.pages).filter(([, page]) => page && canReadPage(state, page));
}
