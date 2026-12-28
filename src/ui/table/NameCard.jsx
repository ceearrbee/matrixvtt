/** A folded name card. The one with the turn is larger, and holds what its creature can do. */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { itemsSignal, spellsSignal } from '../../state/signals.js';
import { ENTITY_TYPES } from '../../utils/constants.js';
import { hpZoneForRatio } from '../../utils/format.js';
import { TOKEN_COLORS } from '../../utils/ui-constants.js';
import { Avatar } from '../Avatar.jsx';
import { isAreaLocked } from '../guides/guide-view.js';
import { cardFields, turnActions } from './name-card.js';
import { useCards } from './use-cards.js';
import { usePins } from './use-pins.js';
import './name-card.css';

export function openSheetOf(ui, entity) {
  if (entity.type === ENTITY_TYPES.NPC) ui.selectNPCById(entity.id);
  else ui.selectCharacterById(entity.id);
}

// The card drags on a press. Its buttons keep theirs.
const KEEP_PRESS = { onMouseDown: (e) => e.stopPropagation(), onTouchStart: (e) => e.stopPropagation(), onKeyDown: (e) => e.stopPropagation() };

export function Actions({ ui, entity, token, more = true }) {
  itemsSignal.value; spellsSignal.value;
  const [pins] = usePins(ui, entity);
  const { askedId, reasonOf, press } = useCards(ui, entity, token);
  const cards = turnActions(ui.state, entity, pins).map((card) => ({ card, reason: reasonOf(card) }));
  const asked = cards.find(({ card, reason }) => reason && card.id === askedId);
  return h('div', { class: 'name-card__actions', ...KEEP_PRESS }, [
    ...cards.map(({ card, reason }) => h('button', {
      key: card.id, type: 'button', class: 'name-card__action', title: [reason, card.text].filter(Boolean).join('. '),
      'data-state': !reason ? 'ready' : card === asked?.card ? 'asked' : 'sunk', onClick: () => press(card),
    }, card === asked?.card ? `${reason}. Play anyway?` : [h('b', null, card.name), ' ', card.value])),
    more && h('button', { key: 'more', type: 'button', class: 'name-card__action name-card__more', title: 'Open the sheet for the rest', onClick: () => openSheetOf(ui, entity) }, 'More'),
    h('span', { key: 'live', class: 'sr-only', 'aria-live': 'polite' }, asked ? `${asked.reason}. Press again to play anyway.` : ''),
  ]);
}

/** Puts a character without a token on the open map. */
export function PlaceButton({ ui, entity }) {
  const [placing, setPlacing] = useState(false);
  const place = async () => {
    setPlacing(true);
    await ui.placeSheetOnMap(entity.id, ENTITY_TYPES.PC);
    setPlacing(false);
  };
  return h('div', { class: 'name-card__actions' }, h('button', {
    type: 'button', class: 'name-card__action', disabled: placing, onClick: place,
  }, 'Put on the map'));
}

export const Bar = ({ ratio }) => h('span', { class: 'name-card__bar', 'data-zone': hpZoneForRatio(ratio), 'aria-hidden': 'true' },
  h('i', { style: { width: `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%` } }));

function Harm({ label, text, ratio, large }) {
  return [
    h('span', { key: 'harm', class: 'name-card__harm combat-init-strip__hp' }, [label && h('span', { class: large || label !== 'HP' ? null : 'sr-only' }, `${label} `), text]),
    ratio !== null && h(Bar, { key: 'bar', ratio }),
  ];
}

/** A small card has room for one condition and a count. */
function ConditionLine({ conditions, large }) {
  const all = conditions.join(', ');
  return h('span', { class: 'name-card__conditions', title: all }, large ? all : [
    h('span', { key: 'shown', 'aria-hidden': 'true' }, [h('b', null, conditions[0]), conditions.length > 1 && h('i', null, `+${conditions.length - 1}`)]),
    h('span', { key: 'all', class: 'sr-only' }, all),
  ]);
}

/** @param {{ ui: any, entry?: any, token?: any, entity?: any, large?: boolean }} props `large`: this one has the turn */
export function NameCard({ ui, entry, token, entity: sheet, large: hasTurn = false }) {
  const { entity, isOwn, name, foe, place, line, conditions, harm, defence, stats, canOpen, canAct, canPlace, waiting } = cardFields(ui, { entry, token, entity: sheet });
  const large = isOwn ?? hasTurn;
  // Harm and two numbers fill the width.
  const numbers = [defence, ...(large ? stats : [])].filter(Boolean).slice(0, 2);
  const about = waiting || [entry?.initiative != null && `Initiative ${entry.initiative}`, line].filter(Boolean).join(' · ');
  return h('div', { class: 'name-card', 'data-large': String(large), 'data-foe': String(foe) }, [
    h('div', { key: 'head', class: 'name-card__head' }, [
      h(Avatar, { imageUrl: token?.image_url ?? entity?.image_url, name, color: token?.color ?? entity?.color ?? TOKEN_COLORS.BODY_FALLBACK, size: 38 }),
      h('div', { class: 'name-card__title' }, [
        h('span', { class: 'name-card__name combat-init-strip__name' }, name),
        large && about && h('small', { class: waiting ? 'name-card__waiting' : null }, about),
        place && h('span', { class: 'sr-only' }, ` ${place} `),
      ]),
    ]),
    foe && h('span', { key: 'foe', class: 'name-card__foe' }, 'Foe'),
    canOpen && h('button', {
      // The card itself takes the focus where a GM can move it.
      key: 'open', type: 'button', class: 'name-card__open', tabindex: entry && ui.state.isGM() ? -1 : 0, 'aria-label': `Open the sheet of ${name}`, onClick: () => openSheetOf(ui, entity),
    }),
    conditions.length > 0 && h(ConditionLine, { key: 'conditions', conditions, large }),
    h('div', { key: 'line', class: 'name-card__line' }, [
      harm && h(Harm, { ...harm, large }),
      ...numbers.map(({ label, value }) => h('span', { key: label, class: 'name-card__number' }, [`${label} `, h('b', null, value)])),
    ]),
    canPlace && h(PlaceButton, { key: 'place', ui, entity }),
    large && canAct && !isAreaLocked(ui, 'sheet') && h(Actions, { key: 'actions', ui, entity, token }),
  ]);
}
