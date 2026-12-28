/** One object from the shelf, opened beside it. The map and the story stay in use, so it holds no focus. */
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { registerOverlayCloser } from '../close-drawer.js';
import { charactersSignal, npcsSignal, settingsSignal, tokensSignal } from '../../state/signals.js';
import { selectedCharacterIdSignal } from '../../state/ui-signals.js';
import { Hand } from './Hand.jsx';
import { MapTray } from './MapTray.jsx';
import { NotesPaper } from './NotesPaper.jsx';
import { PeoplePaper } from './PeoplePaper.jsx';
import { PickCharacter } from './PickCharacter.jsx';
import { ShowPaper } from './ShowPaper.jsx';
import { seatEntity } from './seat.js';
import { CHOOSE, THING, THING_NAMES } from './things.js';
import { useDragPast } from './use-drag-past.js';
import './hand.css';
import './open-thing.css';
import './people.css';

const onShelf = (thing) => /** @type {HTMLElement | null} */ (document.querySelector(`.shelf [data-thing="${thing}"], .phone-nav [data-view="things"]`));

/** The focus goes in with a press on the shelf, and back there, or to Things on a phone. One that opened by itself (`quiet`) leaves it where it is, and the map keeps its arrow keys. */
function useShelfFocus(panel, thing, quiet) {
  useEffect(() => {
    const object = panel.current;
    const opener = document.activeElement;
    if (opener === onShelf(thing) || !(quiet || opener?.closest('.almanac-map'))) object.focus();
    return () => {
      const active = document.activeElement;
      if (!active || active === document.body || object.contains(active)) onShelf(thing)?.focus();
    };
  }, []);
}

/** @param {{ thing: string, name?: string, label?: string, onClose: () => void, panel: any, quiet?: boolean, dragging?: string | null, children?: any }} props */
function OpenThing({ thing, name = THING_NAMES[thing], label, onClose, panel, quiet = false, dragging = null, children }) {
  useShelfFocus(panel, thing, quiet);
  useEffect(() => registerOverlayCloser(() => { onClose(); return true; }), []);
  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    onClose();
  };
  return h('div', {
    class: 'open-thing', ref: panel, 'data-thing': thing, 'data-dragging': dragging, role: 'group', 'aria-label': name, tabindex: -1, onKeyDown,
  }, [
    // Written on the object itself, as decoration: the group has its name already.
    label && h('span', { key: 'label', class: 'open-thing__label', 'aria-hidden': 'true' }, label),
    h('button', { key: 'close', type: 'button', class: 'open-thing__close', 'aria-label': `Close ${name}`, title: 'Close', onClick: onClose }, '×'),
    h('div', { key: 'body', class: 'open-thing__body' }, children),
  ]);
}

function MapsThing({ ui, onClose }) {
  settingsSignal.value;
  const panel = useRef(/** @type {HTMLElement | null} */ (null));
  const { dragging, dragProps } = useDragPast(panel);
  return h(OpenThing, { thing: THING.MAPS, label: ui.state.settings?.name, onClose, panel, dragging }, h(ShowPaper, { ui, dragProps }));
}

/** A player's cards, or the characters to choose from while they have none. */
function CardsThing({ ui, phone, onClose }) {
  charactersSignal.value; npcsSignal.value; tokensSignal.value; settingsSignal.value; selectedCharacterIdSignal.value;
  const panel = useRef(/** @type {HTMLElement | null} */ (null));
  const entity = seatEntity(ui.state);
  return entity
    ? h(OpenThing, { thing: THING.CARDS, label: 'Cards', onClose, panel }, h(Hand, { ui, entity, phone, key: entity.id }))
    : h(OpenThing, { thing: THING.CARDS, name: CHOOSE, onClose, panel, quiet: true }, h(PickCharacter, { ui, onWatch: onClose }));
}

/** @param {{ ui: any, thing: string, onClose: () => void, fogOpen?: boolean, onFogOpen?: (open: boolean) => void, phone?: boolean }} props */
export function OpenedThing({ ui, thing, onClose, fogOpen, onFogOpen, phone = false }) {
  const panel = useRef(/** @type {HTMLElement | null} */ (null));
  if (thing === THING.MAPS) return h(MapsThing, { ui, onClose });
  if (thing === THING.CARDS) return h(CardsThing, { ui, phone, onClose });
  if (thing === THING.PEOPLE) return h(OpenThing, { thing, label: 'People', onClose, panel }, h(PeoplePaper, { ui }));
  if (thing === THING.TOOLS) return h(OpenThing, { thing, label: 'Map tools', onClose, panel }, h(MapTray, { ui, isGM: ui.state.isGM(), fogOpen, onFogOpen }));
  return h(OpenThing, { thing, onClose, panel }, h(NotesPaper, { ui }));
}
