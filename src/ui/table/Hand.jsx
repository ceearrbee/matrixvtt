/**
 * Your cards. Each card holds everything of one kind, a line for each. A line
 * that cannot be played now is grey and says why. A second press plays it anyway.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { itemsSignal, spellsSignal } from '../../state/signals.js';
import { cardPiles, costSlot, grouped } from './cards.js';
import { useCards } from './use-cards.js';
import { usePins } from './use-pins.js';
import { openCheck } from './felt.js';

const HAND = 'Hand';

/** `level` places a check in its group: an ability is a head, and its skills lie under it. */
function Line({ card, level, reason, asked, costTitle, pinned, onPlay, onPin }) {
  const state = !reason ? 'ready' : asked ? 'asked' : 'sunk';
  const plain = level === 'under' || card.source === 'attributes';
  const cost = reason || costTitle;
  return h('li', { class: 'hand-line', 'data-state': state, 'data-level': level }, [
    h('button', { type: 'button', class: 'hand-line__play', title: level === 'under' ? card.text : undefined, onClick: onPlay }, [
      h('span', { class: 'hand-line__top' }, [h('b', { class: 'hand-line__name' }, card.name), ' ', !asked && cost && h('span', { class: 'hand-line__cost' }, cost), ' ', card.value && h('b', { class: 'hand-line__value' }, card.value)]),
      asked && h('span', { class: 'hand-line__asked' }, [h('b', null, `${reason}.`), ' Press again to play anyway.']),
      !asked && !plain && card.text && h('span', { class: 'hand-line__text' }, card.text),
    ]),
    h('button', {
      type: 'button', class: 'hand-pin', 'aria-pressed': String(pinned), 'aria-label': `Keep ${card.name} in your hand`,
      title: pinned ? 'In your hand' : 'Keep in your hand', onClick: onPin,
    }, h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, h('path', { d: 'M4 1.5h8v13l-4-3.5-4 3.5z' }))),
  ]);
}

/** On a desk all cards lie open. A `phone` has room for one, so buttons switch between them. */
export function Hand({ ui, entity, phone = false }) {
  itemsSignal.value; spellsSignal.value;
  const [pins, setPins] = usePins(ui, entity);
  const [picked, setPicked] = useState(/** @type {string | null} */ (null));
  const { askedId, reasonOf, leftOf, press, forget } = useCards(ui, entity);

  const piles = cardPiles(ui.state, entity);
  if (piles.length === 0) return h('div', { class: 'hand' });

  const ruleset = ui.state.settings?.systemConfig;
  const held = { label: HAND, cards: piles.flatMap((p) => p.cards).filter((c) => pins.includes(c.id)) };
  const filled = held.cards.length > 0 ? [held, ...piles] : piles;
  const open = [held, ...piles].find((p) => p.label === picked) ?? filled[0];
  const shown = phone ? [open] : filled;

  const check = openCheck(entity);
  const faceOf = (card) => (check && card.item.action?.modifier ? { ...card, text: `Adds to your roll of ${check.check.total}` } : card);

  const pin = (id) => setPins(pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]);
  const asked = shown.flatMap((p) => p.cards).find((card) => card.id === askedId && reasonOf(card));
  const line = ({ card, level }) => h(Line, {
    key: card.id, card: faceOf(card), level, reason: reasonOf(card), asked: card === asked,
    costTitle: leftOf(card) > 0 ? `${leftOf(card)} more` : costSlot(ruleset, card)?.title,
    pinned: pins.includes(card.id), onPlay: () => press(card), onPin: () => pin(card.id),
  });

  return h('section', { class: 'hand', 'data-tour': 'cards', 'aria-label': 'Cards' }, [
    phone && h('div', { class: 'hand__bar table-paper' }, h('div', { class: 'hand__piles', role: 'group', 'aria-label': 'Card piles' }, [held, ...piles].map(({ label, cards: { length } }) => h('button', {
      key: label, type: 'button', 'aria-pressed': String(label === open.label),
      onClick: () => { setPicked(label); forget(); },
    }, [label, ' ', h('small', null, String(length))])))),
    h('div', { class: 'hand__papers' }, shown.map(({ label, cards }) => h('section', { key: label, class: 'hand-paper table-paper', 'aria-label': label }, [
      !phone && h('h3', { class: 'hand-paper__title' }, label),
      cards.length === 0
        ? h('p', { class: 'hand__empty' }, 'Your hand is empty. Mark a line on another card to keep it here.')
        : h('ul', { class: 'hand-paper__lines' }, (label === HAND ? cards.map((card) => ({ card })) : grouped(cards)).map(line)),
    ]))),
    h('div', { class: 'sr-only', 'aria-live': 'polite' }, asked ? `${reasonOf(asked)}. Press again to play anyway.` : ''),
  ]);
}
