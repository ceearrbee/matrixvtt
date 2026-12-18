/**
 * Your cards, in piles. A card that cannot be played now lies lower and says
 * why when pressed. A second press plays it anyway.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { itemsSignal, spellsSignal } from '../../state/signals.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { useStorageSubscription } from '../hooks/use-storage.js';
import { cardPiles, costSlot } from './cards.js';
import { useCards } from './use-cards.js';
import { openCheck } from './felt.js';

const HAND = 'Hand';

const parsePins = (raw) => {
  const ids = JSON.parse(raw ?? '[]');
  return Array.isArray(ids) ? ids : [];
};

function Card({ card, reason, asked, costTitle, pinned, onPlay, onPin }) {
  const state = !reason ? 'ready' : asked ? 'asked' : 'sunk';
  return h('div', { class: 'hand-slot', 'data-state': state }, [
    h('button', { type: 'button', class: 'hand-card table-paper', onClick: onPlay }, [
      h('b', { class: 'hand-card__name' }, card.name),
      reason && h('span', { class: 'hand-card__reason' }, asked ? [h('b', null, `${reason}.`), ' Press again to play anyway.'] : reason),
      card.value && h('span', { class: 'hand-card__value' }, card.value),
      card.text && h('span', { class: 'hand-card__text' }, card.text),
      !reason && costTitle && h('span', { class: 'hand-card__cost' }, costTitle),
    ]),
    h('button', {
      type: 'button', class: 'hand-pin', 'aria-pressed': String(pinned), 'aria-label': `Keep ${card.name} in your hand`,
      title: pinned ? 'In your hand' : 'Keep in your hand', onClick: onPin,
    }, h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, h('path', { d: 'M4 1.5h8v13l-4-3.5-4 3.5z' }))),
  ]);
}

export function Hand({ ui, entity, lower = null }) {
  itemsSignal.value; spellsSignal.value;
  const [pins, setPins] = useStorageSubscription(`${STORAGE_KEYS.HAND}:${entity?.id}`, {
    parse: parsePins, serialize: JSON.stringify, userId: ui.widgetManager?.userId,
  });
  const [picked, setPicked] = useState(/** @type {string | null} */ (null));
  const { askedId, reasonOf, leftOf, press, forget } = useCards(ui, entity);

  const piles = cardPiles(ui.state, entity);
  const lowerButton = lower && h('button', { key: 'lower', type: 'button', class: 'hand__lower', onClick: lower.onToggle }, lower.low ? 'Raise' : 'Lower');
  if (piles.length === 0) return h('div', { class: 'hand' }, lowerButton && h('div', { class: 'hand__bar table-paper' }, lowerButton));

  const ruleset = ui.state.settings?.systemConfig;
  const held = { label: HAND, cards: piles.flatMap((p) => p.cards).filter((c) => pins.includes(c.id)) };
  const shown = [held, ...piles].find((p) => p.label === picked) ?? (held.cards.length > 0 ? held : piles[0]);

  const open = openCheck(entity);
  const faceOf = (card) => (open && card.item.action?.modifier ? { ...card, text: `Adds to your roll of ${open.check.total}` } : card);

  const pin = (id) => setPins(pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]);
  const cards = shown.cards.map((card) => ({ card, reason: reasonOf(card) }));
  const asked = cards.find(({ card, reason }) => reason && card.id === askedId);

  return h('section', { class: 'hand', 'data-tour': 'cards', 'aria-label': 'Cards' }, [
    h('div', { class: 'hand__bar table-paper' }, [h('div', { class: 'hand__piles', role: 'group', 'aria-label': 'Card piles' }, [held, ...piles].map(({ label, cards: { length } }) => h('button', {
      key: label, type: 'button', 'aria-pressed': String(label === shown.label),
      onClick: () => { setPicked(label); forget(); },
    }, [label, ' ', h('small', null, String(length))]))), lowerButton]),
    h('div', { class: 'hand__cards', key: shown.label, role: 'group', 'aria-label': `${shown.label} cards` },
      cards.length === 0
        ? h('p', { class: 'hand__empty' }, 'Your hand is empty. Mark a card in another pile to keep it here.')
        : cards.map(({ card, reason }) => h(Card, {
          key: card.id, card: faceOf(card), reason, asked: askedId === card.id, costTitle: leftOf(card) > 0 ? `${leftOf(card)} more` : costSlot(ruleset, card)?.title,
          pinned: pins.includes(card.id), onPlay: () => press(card), onPin: () => pin(card.id),
        }))),
    h('div', { class: 'sr-only', 'aria-live': 'polite' }, asked ? `${asked.reason}. Press again to play anyway.` : ''),
  ]);
}
