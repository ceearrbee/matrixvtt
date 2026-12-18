/** The selected creature: its sheet, then what it can do, then the GM's notes on it. */
import { h } from 'preact';
import { itemsSignal, spellsSignal } from '../../state/signals.js';
import { FirstPaper } from './FirstPaper.jsx';
import { SheetCard } from './SheetCard.jsx';
import { cardPiles } from './cards.js';
import { useCards } from './use-cards.js';
import { plainText } from './plain-text.js';

const CHECK_SOURCES = ['attributes', 'skills'];

function Action({ card, reason, asked, onPress }) {
  return h('button', { type: 'button', class: 'creature-action', title: card.text, 'data-sunk': String(!!reason), onClick: onPress }, [
    h('b', null, card.name),
    h('span', { 'aria-live': reason ? 'polite' : undefined }, asked ? `${reason}. Press again to play anyway.` : reason || card.value || card.text),
  ]);
}

export function CreaturePaper({ ui, entity }) {
  itemsSignal.value; spellsSignal.value;
  const { askedId, reasonOf, press } = useCards(ui, entity);
  if (!entity) return h(FirstPaper, { ui });
  const me = ui.widgetManager?.userId;
  const player = entity.player_user_id || entity.claimed_by_user_id;
  const runByPlayer = player && player !== me;
  const cards = runByPlayer ? [] : cardPiles(ui.state, entity).flatMap((pile) => pile.cards);
  const isCheck = (card) => CHECK_SOURCES.includes(card.source);
  const checks = cards.filter(isCheck);
  const notes = plainText(entity.notes);
  const buttons = (list) => list.map((card) => {
    const reason = reasonOf(card);
    return h(Action, { key: card.id, card, reason, asked: reason && askedId === card.id, onPress: () => press(card) });
  });

  return h(SheetCard, { ui, entity, numbers: checks.length === 0 }, [
    runByPlayer && h('p', { class: 'gm-paper__hint', key: 'player' }, 'Run by its player.'),
    h('div', { class: 'creature-actions', 'data-tour': 'creature', key: 'actions' }, buttons(cards.filter((c) => !isCheck(c)))),
    notes && h('p', { class: 'gm-paper__text', key: 'notes' }, notes),
    checks.length > 0 && h('div', { class: 'creature-actions creature-actions--checks', role: 'group', 'aria-label': 'Checks', key: 'checks' }, buttons(checks)),
  ]);
}
