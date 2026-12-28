/**
 * The card under the map on a phone. A player sees their own character, and a
 * GM sees whoever has the turn. A tool in hand takes its place.
 */
import { h } from 'preact';
import { useEffect } from 'preact/hooks';
import { charactersSignal, initiativeSignal, npcsSignal, tokensSignal } from '../../state/signals.js';
import { activeMapToolSignal, selectedCharacterIdSignal, selectedNPCIdSignal, selectedTokenSignal } from '../../state/ui-signals.js';
import { pickMapTool } from '../../map/tool-groups.js';
import { TOKEN_COLORS } from '../../utils/ui-constants.js';
import { Avatar } from '../Avatar.jsx';
import { isCombatEntryVisible } from '../combat/combat-visibility.js';
import { isAreaLocked } from '../guides/guide-view.js';
import { Actions, Bar, PlaceButton, openSheetOf } from './NameCard.jsx';
import { DiceRow } from './DiceRow.jsx';
import { cardFields } from './name-card.js';
import { seatEntity, seatToken } from './seat.js';
import { toolInHand } from './things.js';

const turnOf = ({ active, order, current_index: at }) => (active ? order[at] : null);

/** The map goes to whoever has the turn, once each turn. */
export function useTurnOnMap(ui, on) {
  const initiative = initiativeSignal.value;
  const entry = turnOf(initiative);
  const seen = entry && isCombatEntryVisible(ui.state, entry, ui.state.isGM());
  const tokenId = on && seen ? entry.token_id : null;
  useEffect(() => {
    ui.mapRenderer?.frameToken?.(tokenId);
  }, [tokenId, initiative.round, on]);
}

function whoseCard({ state }) {
  const initiative = initiativeSignal.value;
  const isGM = state.isGM();
  const sheet = seatEntity(state);
  const mine = isGM ? null : sheet;
  const entry = mine
    ? initiative.active && initiative.order.find((e) => state.tokens.get(e.token_id)?.sheet_id === mine.id)
    : turnOf(initiative);
  if (entry) return isCombatEntryVisible(state, entry, isGM) ? { entry, token: state.tokens.get(entry.token_id) } : null;
  return sheet && { entity: sheet, token: seatToken(state, sheet) };
}

function Steps({ ui, entity, ratio }) {
  const step = (by, label) => h('button', { key: by, type: 'button', class: 'phone-turn__step', 'aria-label': label, onClick: () => ui.adjustHP(entity.id, by, entity.type) }, by < 0 ? '−' : '+');
  return h('div', { class: 'phone-turn__hp' }, [step(-1, 'Lose 1 HP'), h(Bar, { key: 'bar', ratio }), step(1, 'Gain 1 HP')]);
}

function Card({ ui, who }) {
  const { entity, name, foe, conditions, harm, defence, stats, canOpen, canAct, canPlace, waiting } = cardFields(ui, who);
  const locked = isAreaLocked(ui, 'sheet');
  const { token } = who;
  const about = waiting || [...[defence, stats[0]].filter(Boolean).map(({ label, value }) => `${label} ${value}`), ...conditions].join(' · ');
  const canStep = harm?.ratio != null && Number.isFinite(entity?.hp_current) && !!ui.state.canEditEntity(entity);
  const head = [
    h(Avatar, { key: 'face', imageUrl: token?.image_url ?? entity?.image_url, name, color: token?.color ?? entity?.color ?? TOKEN_COLORS.BODY_FALLBACK, size: 44 }),
    h('span', { key: 'name', class: 'phone-turn__name' }, [h('b', null, name), foe && h('span', { class: 'sr-only' }, ' Foe '), about && h('small', null, about)]),
    harm && h('span', { key: 'harm', class: 'phone-turn__harm' }, harm.label && harm.label !== 'HP' ? `${harm.label} ${harm.text}` : harm.text),
  ];
  return [
    h('div', { key: 'head', class: 'phone-turn__head' }, [
      ...head,
      canOpen && !locked && h('button', { key: 'open', type: 'button', class: 'name-card__open', 'aria-label': `Open the sheet of ${name}`, onClick: () => openSheetOf(ui, entity) }),
    ]),
    canStep && !locked ? h(Steps, { key: 'hp', ui, entity, ratio: harm.ratio }) : harm?.ratio != null && h(Bar, { key: 'hp', ratio: harm.ratio }),
    canPlace && h(PlaceButton, { key: 'place', ui, entity }),
    canAct && !locked && h(Actions, { key: `actions-${entity.id}`, ui, entity, token, more: false }),
  ];
}

/** @param {{ ui: any, hasMap: boolean }} props */
export function PhoneTurn({ ui, hasMap }) {
  charactersSignal.value; npcsSignal.value; tokensSignal.value;
  selectedTokenSignal.value; selectedCharacterIdSignal.value; selectedNPCIdSignal.value;
  const tool = toolInHand(activeMapToolSignal.value);
  if (tool) {
    return h('div', { class: 'phone-tool' }, [
      h('span', { key: 'name' }, ['In hand: ', h('b', null, tool)]),
      h('button', { key: 'away', type: 'button', class: 'dbt', onClick: () => pickMapTool(ui, 'pointer') }, 'Put away'),
    ]);
  }
  const who = whoseCard(ui);
  const canStart = hasMap && ui.state.isGM();
  const hasTurn = !!who?.entry && who.entry === turnOf(initiativeSignal.value);
  if (!who && !canStart && !initiativeSignal.value.active) return null;
  return h('section', { class: `phone-turn${who ? '' : ' phone-turn--bare'}`, 'data-turn': String(hasTurn), 'aria-label': 'This turn' }, [
    who && h(Card, { key: who.token?.id ?? who.entity?.id, ui, who }),
    h(DiceRow, { key: 'turn', ui, dice: false, canStart }),
  ]);
}
