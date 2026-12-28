/** The objects that lie at the left of the desk. A press opens one, and a second press puts it back. */
import { h } from 'preact';
import { activeMapToolSignal, fullSheetOpenSignal, notebookPageSignal, selectedNPCIdSignal, selectedTokenSignal, viewAsPlayerSignal } from '../../state/ui-signals.js';
import { ENTITY_TYPES, TABS } from '../../utils/constants.js';
import { closeGuide, guideOpenSignal, openGuide } from '../guide-state.js';
import { ShelfThing } from './ShelfThing.jsx';
import { showPane } from './phone-panes.js';
import { seatEntity } from './seat.js';
import { CHOOSE, THING, THING_NAMES, shelfStyle, shelfThings, toolInHand } from './things.js';
import './shelf.css';

const TOUR = {
  [THING.MAPS]: { 'data-tour': 'show-paper' },
  [THING.PEOPLE]: { 'data-tour': 'people' },
  [THING.NOTES]: { 'data-tour': 'notes' },
  [THING.CARDS]: { 'data-tour': 'cards' },
  [THING.TOOLS]: { 'data-tour': 'map-tools' },
  [THING.SHEET]: { 'data-tour': 'sheet' },
};

const closeSheet = () => { fullSheetOpenSignal.value = false; };

/** The sheet of whoever is selected, or the list of characters. */
export function openSheet(ui) {
  const entity = seatEntity(ui.state);
  if (!entity) ui.switchTab(TABS.SHEET);
  else if (entity.type === ENTITY_TYPES.NPC) ui.selectNPCById(entity.id);
  else ui.selectCharacterById(entity.id);
}

/**
 * @param {{ ui: any, isGM: boolean, hasMap: boolean, hasCards: boolean, choosing: boolean, sheetLocked: boolean, thing: string | null,
 *   phone?: boolean, onThing: (thing: string | null) => void }} props `choosing`: the player has no character yet.
 */
export function Shelf({ ui, isGM, hasMap, hasCards, choosing, sheetLocked, thing, phone = false, onThing }) {
  selectedTokenSignal.value; selectedNPCIdSignal.value;
  const inHand = toolInHand(activeMapToolSignal.value);
  const playerView = viewAsPlayerSignal.value;
  const isOpen = {
    [THING.SHEET]: fullSheetOpenSignal.value && thing !== THING.PEOPLE,
    [THING.GUIDE]: guideOpenSignal.value,
  };
  const press = {
    [THING.PEOPLE]: () => { onThing(null); if (thing !== THING.PEOPLE) ui.switchTab(TABS.PARTY); },
    [THING.SHEET]: () => { if (isOpen[THING.SHEET]) closeSheet(); else openSheet(ui); },
    [THING.JOURNAL]: () => { onThing(null); notebookPageSignal.value = 'journal'; showPane('book'); },
    [THING.GUIDE]: () => { onThing(null); if (guideOpenSignal.value) closeGuide(); else openGuide(); },
  };

  // The tour and the guide pass over what needs a character.
  const anchor = (id) => (choosing && (id === THING.CARDS || id === THING.SHEET) ? null : TOUR[id]);

  const things = shelfThings({ isGM, hasMap, hasCards, sheetLocked, phone });
  return h('nav', { class: 'shelf', 'data-tour': 'shelf', 'aria-label': 'Your things', style: shelfStyle(things) }, things.map((id) => h(ShelfThing, {
    key: id, ui, id, phone, open: isOpen[id] ?? thing === id, name: id === THING.CARDS && choosing ? CHOOSE : THING_NAMES[id], anchor: anchor(id),
    onPress: press[id] ?? (() => onThing(thing === id ? null : id)),
  }, [
    id === THING.TOOLS && inHand && h('small', { class: 'shelf__note', key: 'note' }, [h('span', { class: 'sr-only' }, ', in hand: '), inHand]),
    id === THING.TOOLS && playerView && h('small', { class: 'shelf__note', key: 'view' }, [h('span', { class: 'sr-only' }, ', '), 'Player view']),
  ])));
}
